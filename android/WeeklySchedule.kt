package app.rollcall.student

import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

internal data class ScheduleSlot(
    val id: String, val name: String, val start: String, val end: String,
    val location: String = "", val recess: Boolean = false, val mark: String = ""
)

internal data class Occurrence(val key: String, val start: Long, val end: Long, val slot: ScheduleSlot)

// Rebuild from local calendar days on every alarm. Adding a fixed 24 hours
// would shift classes across daylight saving changes.
internal fun rollingSchedule(
    now: Long,
    week: List<List<ScheduleSlot>>,
    overrideFor: (String) -> List<ScheduleSlot>?,
    zone: TimeZone = TimeZone.getDefault()
): List<Occurrence> {
    val calendar = Calendar.getInstance(zone, Locale.US).apply { timeInMillis = now }
    val date = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = zone }
    fun at(clock: String): Long = (calendar.clone() as Calendar).apply {
        set(Calendar.HOUR_OF_DAY, clock.substring(0, 2).toInt())
        set(Calendar.MINUTE, clock.substring(3).toInt())
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
    }.timeInMillis
    val result = mutableListOf<Occurrence>()
    repeat(8) {
        val key = date.format(calendar.time)
        // An empty date override is a holiday, not a missing override.
        val slots = overrideFor(key) ?: week[calendar.get(Calendar.DAY_OF_WEEK) - 1]
        for (slot in slots) {
            if (slot.mark == "C") continue
            val start = at(slot.start)
            val end = at(slot.end)
            if (end > start) result.add(Occurrence(key + slot.id, start, end, slot))
        }
        calendar.add(Calendar.DAY_OF_MONTH, 1)
    }
    return result.sortedBy { it.start }
}

internal fun nextRefresh(
    now: Long, times: List<Pair<Long,Long>>, lead: Long, recurring: Boolean,
    zone: TimeZone = TimeZone.getDefault()
): Long? {
    val boundary = times.asSequence().flatMap { (start,end) ->
        sequenceOf(start - lead, start, end)
    }.filter { it > now }.minOrNull()
    if (!recurring) return boundary
    // A long holiday can leave the entire preview empty. Always roll it forward.
    val tomorrow = Calendar.getInstance(zone, Locale.US).apply {
        timeInMillis = now
        add(Calendar.DAY_OF_MONTH, 1)
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
    }.timeInMillis
    return minOf(boundary ?: tomorrow, tomorrow)
}
