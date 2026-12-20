package app.rollcall.student

import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

fun main() {
    val zone = TimeZone.getTimeZone("America/New_York")
    val format = SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US).apply { timeZone = zone }
    fun instant(text: String) = format.parse(text)!!.time
    val lecture = ScheduleSlot("a", "Networks", "09:00", "10:00", "208")
    val week = List(7) { if (it == 1) listOf(lecture) else emptyList() }
    val exceptions = mapOf(
        "2026-03-02" to emptyList(),
        "2026-03-09" to emptyList(),
        "2026-03-16" to listOf(lecture.copy(mark = "C")),
        "2026-03-21" to listOf(lecture.copy(mark = "A"), ScheduleSlot("b","Lunch","12:15","13:00",recess=true))
    )
    fun events(now: Long) = rollingSchedule(now, week, exceptions::get, zone)
    var now = instant("2026-03-01 12:00")
    check(events(now).isEmpty())
    check(nextRefresh(now, emptyList(), 0L, false, zone) == null)
    // Advance only via the alarms produced by the previous refresh, without a new app launch.
    val seen = mutableSetOf<String>()
    repeat(70) {
        val schedule = events(now)
        val times = schedule.map { it.start to it.end }
        schedule.filter { it.start == now }.forEach { seen.add(it.key) }
        val alarm = nextRefresh(now, times, 600000L, true, zone)!!
        check(alarm > now)
        now = alarm
    }
    check("2026-03-02a" !in seen && "2026-03-09a" !in seen && "2026-03-16a" !in seen)
    check("2026-03-21a" in seen && "2026-03-21b" in seen && "2026-04-06a" in seen)
    val saturday = events(instant("2026-03-21 00:01"))
    check(saturday[0].slot.mark == "A" && saturday[1].slot.recess)
    check(saturday[2].slot.mark.isEmpty() && saturday[2].start == instant("2026-03-23 09:00"))
    val sunday = instant("2026-03-08 00:01")
    check(nextRefresh(sunday, emptyList(), 0, true, zone) == instant("2026-03-09 00:00"))
    val regular = rollingSchedule(sunday, week, { null }, zone)
    check(regular.first().start == instant("2026-03-09 09:00"))
    val start = regular.first().start
    check(nextRefresh(start-3600000, listOf(start to regular.first().end), 600000L, true, zone) == start-600000)
    println("Recurring schedule, holidays, extra classes, alarms and daylight saving checks passed")
}
