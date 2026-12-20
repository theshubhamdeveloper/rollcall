package app.rollcall.student

import android.Manifest
import android.app.*
import android.graphics.Color
import android.graphics.Typeface
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.StyleSpan
import android.os.SystemClock
import android.os.Bundle
import androidx.core.graphics.ColorUtils
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import android.appwidget.*
import android.content.*
import android.content.pm.PackageManager
import android.os.Build
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.RemoteViews
import org.json.JSONObject
import org.json.JSONArray
import android.view.View
import java.text.SimpleDateFormat
import java.util.*

private const val channel = "classes"
private const val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
private fun Context.store() = getSharedPreferences("schedule", Context.MODE_PRIVATE)

class MainActivity : TauriActivity() {
    var pendingUpdate: java.io.File? = null

    override fun onResume() {
        super.onResume()
        AppUpdates.resume(this)
    }

    override fun onDestroy() {
        AppUpdates.cancelPermission(this)
        super.onDestroy()
    }

    private var barColor: Int? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        AppUpdates.start(applicationContext)
        val content = findViewById<View>(android.R.id.content)
        // Keep the entire WebView, including scrolling pages and dialogs, inside
        // the system bars. Only pass unused insets (such as the keyboard) on.
        ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
            val safe = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            view.setPadding(safe.left, safe.top, safe.right, safe.bottom)
            insets.inset(safe.left, safe.top, safe.right, safe.bottom)
        }
        applyBarColor(store().getInt("barColor", Color.rgb(18, 18, 19)))
        ViewCompat.requestApplyInsets(content)
    }

    @Suppress("DEPRECATION")
    fun applyBarColor(color: Int) {
        if (barColor == color) return
        barColor = color
        // On edge-to-edge Android the padded content draws behind the clock.
        findViewById<View>(android.R.id.content).setBackgroundColor(color)
        if (Build.VERSION.SDK_INT < 35) window.statusBarColor = color
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        val light = ColorUtils.calculateLuminance(color) > 0.5
        controller.isAppearanceLightStatusBars = light
        if (Build.VERSION.SDK_INT >= 26) controller.isAppearanceLightNavigationBars = light
        if (Build.VERSION.SDK_INT in 26..34) window.navigationBarColor = color
        store().edit().putInt("barColor", color).apply()
    }

    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
        webView.addJavascriptInterface(Bridge(this), "Rollcall")
    }

    override fun onRequestPermissionsResult(code: Int, permissions: Array<out String>, results: IntArray) {
        super.onRequestPermissionsResult(code, permissions, results)
        if (code == 375) refresh(this)
    }
}

class Bridge(private val activity: MainActivity) {
    @JavascriptInterface
    fun updateState(): String = AppUpdates.state(activity)

    @JavascriptInterface
    fun checkUpdate() = AppUpdates.check(activity.applicationContext, true)

    @JavascriptInterface
    fun installUpdate(tag: String) = AppUpdates.install(activity, tag)

    @JavascriptInterface
    fun pending(): String = activity.store().getString("marks", "{}") ?: "{}"

    @JavascriptInterface
    fun acknowledge(keys: String) {
        val ids = runCatching { JSONArray(keys) }.getOrNull() ?: return
        activity.runOnUiThread {
            val saved = JSONObject(pending())
            for (i in 0 until ids.length()) saved.remove(ids.optString(i))
            activity.store().edit().putString("marks", saved.toString()).apply()
        }
    }

    @JavascriptInterface
    fun schedule(raw: String) {
        val plan = runCatching { JSONObject(raw) }.getOrNull() ?: return
        if (plan.optJSONArray("week")?.length() != 7) return
        activity.runOnUiThread {
            val background = plan.optJSONObject("colors")?.optString("bg")
            if (background != null && background.matches(Regex("#[0-9a-fA-F]{6}"))) {
                activity.applyBarColor(Color.parseColor(background))
            }
            val enabled = plan.optBoolean("ask") || plan.optBoolean("next")
            val prompt = enabled && !activity.store().getBoolean("enabled", false)
            activity.store().edit().putString("plan", raw).putBoolean("enabled", enabled).apply()
            if (prompt && Build.VERSION.SDK_INT >= 33 &&
                activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                activity.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 375)
            }
            refresh(activity)
        }
    }
}

private fun JSONArray.slots(): List<ScheduleSlot> = (0 until length()).map { index ->
    val x = getJSONObject(index)
    ScheduleSlot(x.getString("id"), x.getString("name"), x.getString("start"), x.getString("end"),
        x.optString("location"), x.optBoolean("recess"), x.optString("mark"))
}

private fun JSONObject.lecturesAt(now: Long): List<JSONObject> {
    val week = optJSONArray("week")
    if (week == null || week.length() != 7) {
        // Keep an older installation's pending reminders until its first launch.
        val old = optJSONArray("lectures") ?: return emptyList()
        return (0 until old.length()).map { old.getJSONObject(it) }
    }
    val dates = optJSONObject("dates")
    val template = (0..6).map { week.getJSONArray(it).slots() }
    return rollingSchedule(now, template, { day -> dates?.optJSONArray(day)?.slots() }).map { event ->
        JSONObject().put("key", event.key).put("name", event.slot.name)
            .put("start", event.start).put("end", event.end).put("location", event.slot.location)
            .put("mark", event.slot.mark).put("recess", event.slot.recess)
    }
}

class LectureReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        intent.getStringExtra("unpin")?.let { key ->
            context.store().edit().putString("unpinnedClass", key).apply()
        }
        val value = intent.getStringExtra("mark")
        val key = intent.getStringExtra("key")
        if (key != null && (value == "P" || value == "A")) {
            val prefs = context.store()
            val plan = JSONObject(prefs.getString("plan", "{}") ?: "{}")
            val queued = JSONObject(prefs.getString("marks", "{}") ?: "{}")
            val now = System.currentTimeMillis()
            // A delayed tap on an old widget must never mark a different class.
            val valid = plan.lecturesAt(now).any {
                it.optString("key") == key && it.optString("mark").isEmpty() &&
                    !it.optBoolean("recess") && now >= it.getLong("start") &&
                    (now < it.getLong("end") || plan.optBoolean("ask"))
            }
            if (valid && !queued.has(key)) {
                queued.put(key, value)
                prefs.edit().putString("marks", queued.toString()).apply()
            }
        }
        refresh(context)
    }
}

class TimetableWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = refresh(context)
}

@Suppress("DEPRECATION")
private fun refresh(c: Context) {
    val plan = JSONObject(c.store().getString("plan", "{}") ?: "{}")
    val now = System.currentTimeMillis()
    val classes = plan.lecturesAt(now)
    val saved = JSONObject(c.store().getString("marks", "{}") ?: "{}")
    fun status(x: JSONObject): String = saved.optString(x.optString("key"), x.optString("mark"))
    fun action(x: JSONObject, value: String): PendingIntent {
        val key = x.getString("key")
        val intent = Intent(c, LectureReceiver::class.java).setAction("app.rollcall.student.$key.$value")
            .putExtra("key", key).putExtra("mark", value)
        return PendingIntent.getBroadcast(c, 2, intent, flags)
    }
    val upcoming = classes.filter { it.getLong("end") > now }
    val current = upcoming.firstOrNull()?.takeIf { it.getLong("start") <= now }
    val next = upcoming.firstOrNull { it.getLong("start") > now }
    val lead = plan.optInt("lead", 10) * 60000L
    val day = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT)
    val today = day.format(Date(now))
    val clock = SimpleDateFormat("h:mm a", Locale.getDefault())
    val weekday = SimpleDateFormat("EEE", Locale.getDefault())
    fun today(x: JSONObject) = day.format(Date(x.getLong("start"))) == today
    fun time(x: JSONObject, field: String = "start") = clock.format(Date(x.getLong(field)))
    fun location(x: JSONObject) = x.optString("location").trim().takeIf { plan.optBoolean("rooms", true) }.orEmpty()
    fun venue(x: JSONObject) = location(x).takeIf { it.isNotEmpty() }?.let { " · $it" }.orEmpty()
    fun label(x: JSONObject): String {
        val prefix = if (today(x)) "" else weekday.format(Date(x.getLong("start"))) + " "
        return prefix + time(x) + "  " + x.getString("name") + venue(x)
    }
    fun markLabel(x: JSONObject) = when (status(x)) {
        "P" -> "Present"
        "A" -> "Absent"
        else -> ""
    }
    val colors = plan.optJSONObject("colors")
    fun color(token: String, fallback: String): Int =
        runCatching { Color.parseColor(colors?.getString(token) ?: fallback) }.getOrDefault(Color.parseColor(fallback))
    val accent = color("primary", "#ff975e")
    val fg = color("fg", "#faf7f5")
    val tap = PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java)
        .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), flags)
    val widget = RemoteViews(c.packageName, R.layout.timetable)
    val focus = upcoming.firstOrNull()
    val active = current?.takeIf { !it.optBoolean("recess") && status(it).isEmpty() }
    val state = when {
        focus == null -> "ROLLCALL"
        current == null -> "UP NEXT · " + (if (today(focus)) "TODAY" else weekday.format(Date(focus.getLong("start"))).uppercase())
        current.optBoolean("recess") -> "ON BREAK"
        status(current).isNotEmpty() -> "NOW · " + markLabel(current).uppercase()
        else -> "IN CLASS"
    }
    widget.setInt(R.id.surface, "setColorFilter", color("panel", "#1c1c1e"))
    widget.setTextColor(R.id.state, accent)
    widget.setTextColor(R.id.countdown, accent)
    widget.setTextColor(R.id.title, fg)
    widget.setTextColor(R.id.detail, color("sub", "#aeaeb5"))
    widget.setTextColor(R.id.timeline, fg)
    widget.setTextViewText(R.id.state, state)
    widget.setTextViewText(R.id.title, focus?.getString("name") ?: "No upcoming classes")
    widget.setTextViewText(R.id.detail, focus?.let {
        time(it) + " – " + time(it, "end") + venue(it)
    } ?: "Tap to open your timetable")
    val deadline = current?.getLong("end") ?: next?.getLong("start")
    if (deadline != null && deadline - now <= 6 * 3600000L) {
        widget.setViewVisibility(R.id.countdown, View.VISIBLE)
        widget.setChronometerCountDown(R.id.countdown, true)
        widget.setChronometer(R.id.countdown, SystemClock.elapsedRealtime() + deadline - now, null, true)
    } else widget.setViewVisibility(R.id.countdown, View.GONE)
    val rows = upcoming.drop(1).take(plan.optInt("preview", 2).coerceIn(0, 2))
    widget.setTextViewText(R.id.timeline, rows.joinToString("\n") { label(it) })
    widget.setOnClickPendingIntent(R.id.widget, tap)
    val showActions = active != null && plan.optBoolean("widgetButtons", true)
    widget.setViewVisibility(R.id.actions, if (showActions) View.VISIBLE else View.GONE)
    if (active != null && showActions) {
        widget.setInt(R.id.present_bg, "setColorFilter", accent)
        widget.setInt(R.id.absent_bg, "setColorFilter", color("secondary", "#2b2b2e"))
        widget.setTextColor(R.id.present, color("on-primary", "#1b1614"))
        widget.setTextColor(R.id.absent, fg)
        widget.setOnClickPendingIntent(R.id.present, action(active, "P"))
        widget.setOnClickPendingIntent(R.id.absent, action(active, "A"))
    }
    val widgets = AppWidgetManager.getInstance(c)
    val ids = widgets.getAppWidgetIds(ComponentName(c, TimetableWidget::class.java))
    if (ids.isNotEmpty()) widgets.updateAppWidget(ids, widget)

    val alarm = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val wake = PendingIntent.getBroadcast(c, 1, Intent(c, LectureReceiver::class.java), flags)
    alarm.cancel(wake)
    if (ids.isNotEmpty() || plan.optBoolean("next") || plan.optBoolean("ask")) {
        val week = plan.optJSONArray("week")
        val recurring = week != null && ((0..6).any { (week.optJSONArray(it)?.length() ?: 0) > 0 } ||
            plan.optJSONObject("dates")?.keys()?.asSequence()?.any { it >= today } == true)
        val times = upcoming.map { it.getLong("start") to it.getLong("end") }
        nextRefresh(now, times, lead, recurring)?.let { at ->
            alarm.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, wake)
        }
    }
    val manager = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= 26)
        manager.createNotificationChannel(NotificationChannel(channel, "Lectures", NotificationManager.IMPORTANCE_DEFAULT))
    if (Build.VERSION.SDK_INT >= 33 &&
        c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
    // Retire the old second reminder when upgrading an existing installation.
    manager.cancel(2)
    val missing = classes.filter {
        plan.optBoolean("ask") && !it.optBoolean("recess") && status(it).isEmpty() && it.getLong("end") <= now
    }
    val between = plan.optBoolean("between", true) && classes.any { today(it) && it.getLong("end") <= now }
    val live = plan.optBoolean("next") && (current != null || (next != null &&
        (next.getLong("start") - now <= lead || (between && today(next)))))
    // Only promote a countdown the student requested for a class in progress.
    // Unpin applies to one dated slot, even if the weekly timetable repeats.
    val tracked = current?.takeIf {
        live && plan.optBoolean("liveUpdates") && !it.optBoolean("recess") &&
            status(it) != "A" && it.getString("key") != c.store().getString("unpinnedClass", null) &&
            Build.VERSION.SDK_INT >= 36 && manager.canPostPromotedNotifications()
    }
    // Keep the countdown after marking Present. Never attach attendance
    // buttons for a past lecture to a live class title.
    val review = if (tracked == null && (!live || active == null)) missing.lastOrNull() else null
    if (!live && review == null) {
        manager.cancel(1)
        return
    }
    val target = review ?: active
    fun period(x: JSONObject) = PeriodText(
        name = x.getString("name"), start = time(x), end = time(x, "end"),
        room = location(x), mark = markLabel(x),
        day = if (today(x)) "" else weekday.format(Date(x.getLong("start")))
    )
    // When a break comes first, keep the next lecture in the collapsed view.
    val nextLecture = upcoming.firstOrNull { it.getLong("start") > now && !it.optBoolean("recess") }
    val following = if (current != null) nextLecture ?: next else next
    val text = notificationText(
        current = if (live) current?.let(::period) else null,
        next = if (live) following?.let(::period) else null,
        review = review?.let(::period),
        remaining = missing.size - (if (review == null) 0 else 1),
        upcomingBreak = if (live && following !== next) next?.let(::period) else null
    )
    fun styled(lines: List<String>, highlight: String): CharSequence {
        val result = SpannableStringBuilder()
        for (line in lines) {
            if (result.isNotEmpty()) result.append("\n")
            val start = result.length
            result.append(line)
            if (line == highlight) result.setSpan(
                StyleSpan(Typeface.BOLD), start, result.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
            )
        }
        return result
    }
    val card = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(c, channel) else Notification.Builder(c)
    card.setSmallIcon(R.drawable.ic_rollcall).setContentIntent(tap).setColor(accent)
        .setVisibility(Notification.VISIBILITY_PUBLIC)
        .setContentTitle(text.title).setSubText(text.subtext)
        .setContentText(styled(listOf(text.summary), text.summary))
        .setStyle(Notification.BigTextStyle()
            .setBigContentTitle(if (live && current != null && review == null) period(current).title else text.title)
            .bigText(styled(text.expanded, text.emphasis)))
        .setOnlyAlertOnce(true).setOngoing(live).setAutoCancel(!live)
    if (live && deadline != null && review == null) {
        card.setWhen(deadline).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true)
        if (Build.VERSION.SDK_INT >= 26) card.setTimeoutAfter(deadline - now)
    }
    if (target != null && plan.optBoolean("buttons", true)) {
        card.addAction(R.drawable.ic_rollcall, "Present", action(target, "P"))
        card.addAction(R.drawable.ic_rollcall, "Absent", action(target, "A"))
    }
    if (tracked != null && Build.VERSION.SDK_INT >= 36) {
        // API 36.0 understands the promotion extra but lacks the builder setter.
        if (Build.VERSION.SDK_INT >= 37) card.setRequestPromotedOngoing(true)
        else card.addExtras(Bundle().apply {
            putBoolean(Notification.EXTRA_REQUEST_PROMOTED_ONGOING, true)
        })
        val key = tracked.getString("key")
        val unpin = Intent(c, LectureReceiver::class.java)
            .setAction("app.rollcall.student.$key.unpin").putExtra("unpin", key)
        card.addAction(R.drawable.ic_rollcall, "Unpin", PendingIntent.getBroadcast(c, 3, unpin, flags))
    }
    manager.notify(1, card.build())
}
