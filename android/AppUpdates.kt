package app.rollcall.student

import android.app.job.*
import android.content.*
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors
import javax.net.ssl.HttpsURLConnection

private const val repo = "theshubhamdeveloper/rollcall"
private const val jobId = 7501
private const val maxBytes = 150L * 1024 * 1024
private fun Context.updates() = getSharedPreferences("updates", Context.MODE_PRIVATE)

class UpdateJob : JobService() {
    override fun onStartJob(params: JobParameters): Boolean {
        AppUpdates.check(applicationContext, false) { jobFinished(params, false) }
        return true
    }
    override fun onStopJob(params: JobParameters) = false
}

object AppUpdates {
    private val worker = Executors.newSingleThreadExecutor()
    @Volatile private var status = "idle"
    @Volatile private var message = ""

    fun start(c: Context) {
        // Background checks are optional. Keep the foreground check if Android rejects the job.
        try {
            val jobs = c.getSystemService(JobScheduler::class.java)
            if (jobs != null && jobs.getPendingJob(jobId) == null) {
                jobs.schedule(JobInfo.Builder(jobId, ComponentName(c, UpdateJob::class.java))
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setPersisted(true).setPeriodic(86_400_000L).build())
            }
        } catch (error: RuntimeException) {
            android.util.Log.w("Rollcall", "Could not schedule background update check", error)
        }
        check(c, false)
    }

    fun state(c: Context): String {
        val result = JSONObject().put("status", status).put("message", message)
        c.updates().getString("release", null)?.let {
            val release = JSONObject(it)
            if (newerRelease(release.getString("tag"), BuildConfig.VERSION_NAME))
                result.put("release", release)
        }
        return result.toString()
    }

    private fun <T> request(url: String, read: (HttpsURLConnection) -> T): T {
        val connection = URL(url).openConnection() as HttpsURLConnection
        connection.connectTimeout = 12_000
        connection.readTimeout = 25_000
        connection.setRequestProperty("User-Agent", "Rollcall-Android")
        try { return read(connection) } finally { connection.disconnect() }
    }

    @Synchronized fun check(c: Context, manual: Boolean, done: () -> Unit = {}) {
        val prefs = c.updates()
        val now = System.currentTimeMillis()
        if (status != "idle" || (!manual && !checkDue(prefs.getLong("checked", 0), now))) {
            done()
            return
        }
        message = ""
        status = "checking"
        worker.execute {
            try {
                val latest = request("https://api.github.com/repos/$repo/releases/latest") { conn ->
                    if (conn.responseCode == 404) null else {
                        require(conn.responseCode == 200)
                        JSONObject(conn.inputStream.bufferedReader().use { it.readText() })
                    }
                }
                var release: JSONObject? = null
                if (latest != null && !latest.optBoolean("prerelease") && !latest.optBoolean("draft")) {
                    val tag = latest.getString("tag_name")
                    if (newerRelease(tag, BuildConfig.VERSION_NAME)) {
                        release = JSONObject().put("tag", tag).put("notes", latest.optString("body").take(8000))
                        val assets = latest.getJSONArray("assets")
                        for (i in 0 until assets.length()) {
                            val asset = assets.getJSONObject(i)
                            val name = asset.getString("name")
                            val digest = asset.optString("digest")
                            if (matchesApk(name, tag) && digest.matches(Regex("sha256:[a-f0-9]{64}"))
                                && asset.getLong("size") in 1..maxBytes) {
                                release.put("apk", name).put("digest", digest).put("size", asset.getLong("size"))
                                break
                            }
                        }
                    }
                }
                prefs.edit().putLong("checked", now).putString("release", release?.toString()).apply()
                if (manual && release == null)
                    message = if (latest == null) "No public release yet." else "You’re up to date."
            } catch (_: Exception) {
                if (manual) message = "Couldn’t check GitHub. Try again when you’re online."
            } finally {
                status = "idle"
                done()
            }
        }
    }

    // Only download a known asset from the cached release. The WebView supplies no URL or file path.
    @Synchronized fun install(activity: MainActivity, tag: String) {
        if (status != "idle") return
        val release = JSONObject(activity.updates().getString("release", null) ?: return)
        val name = release.optString("apk")
        if (release.optString("tag") != tag || !matchesApk(name, tag) ||
            !newerRelease(tag, BuildConfig.VERSION_NAME)) return
        message = ""
        status = "downloading"
        worker.execute {
            val file = File(activity.cacheDir, "rollcall-update.apk")
            try {
                val hash = MessageDigest.getInstance("SHA-256")
                val size = release.getLong("size")
                request("https://github.com/$repo/releases/download/$tag/$name") { conn ->
                    require(conn.responseCode == 200)
                    conn.inputStream.use { input ->
                        file.outputStream().use { output ->
                            val buffer = ByteArray(65536)
                            var count = 0L
                            while (true) {
                                val n = input.read(buffer)
                                if (n < 0) break
                                count += n
                                require(count <= size && count <= maxBytes)
                                hash.update(buffer, 0, n)
                                output.write(buffer, 0, n)
                            }
                            require(count == size)
                        }
                    }
                }
                val digest = hash.digest().joinToString("") { "%02x".format(it) }
                require("sha256:$digest" == release.getString("digest"))
                verify(activity, file, tag)
                activity.runOnUiThread { launch(activity, file) }
            } catch (e: Exception) {
                file.delete()
                message = if (e is SecurityException) "This build uses a different signing key. Your records are safe. Export a backup before switching builds."
                    else "Couldn’t download or verify this update. Try again later."
                status = "idle"
            }
        }
    }

    @Suppress("DEPRECATION")
    private fun verify(c: Context, file: File, tag: String) {
        val pm = c.packageManager
        val apk = requireNotNull(pm.getPackageArchiveInfo(file.path, PackageManager.GET_SIGNATURES))
        val current = pm.getPackageInfo(c.packageName, PackageManager.GET_SIGNATURES)
        require(apk.packageName == c.packageName && apk.versionName == tag.removePrefix("v"))
        require(apk.versionCode > current.versionCode)
        val installed = current.signatures
        if (installed.isNullOrEmpty() || !installed.contentEquals(apk.signatures))
            throw SecurityException("Signing key mismatch")
    }

    private fun launch(activity: MainActivity, file: File) {
        try {
            if (activity.isFinishing || activity.isDestroyed) return
            if (Build.VERSION.SDK_INT >= 26 && !activity.packageManager.canRequestPackageInstalls()) {
                activity.pendingUpdate = file
                activity.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:${activity.packageName}")))
                status = "permission"
                return
            }
            val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", file)
            activity.startActivity(Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
        } catch (_: Exception) {
            activity.pendingUpdate = null
            message = "Couldn’t open Android’s installer."
        } finally {
            if (activity.pendingUpdate == null) status = "idle"
        }
    }

    fun cancelPermission(activity: MainActivity) {
        if (activity.pendingUpdate != null) {
            activity.pendingUpdate = null
            status = "idle"
        }
    }

    fun resume(activity: MainActivity) {
        val file = activity.pendingUpdate ?: return
        activity.pendingUpdate = null
        if (Build.VERSION.SDK_INT >= 26 && !activity.packageManager.canRequestPackageInstalls()) {
            message = "Allow installs from Rollcall to continue."
            status = "idle"
        } else launch(activity, file)
    }
}
