package app.rollcall.student

// Keep the notification readable even when Android shows just two lines.
internal data class PeriodText(
    val name: String,
    val start: String,
    val end: String,
    val room: String = "",
    val day: String = "",
    val mark: String = ""
) {
    val title get() = if (room.isBlank()) name else "$name ($room)"
    val startsAt get() = if (day.isBlank()) start else "$day $start"
    val hours get() = "$startsAt – $end"
    val nextLine get() = "Next · $title · $startsAt"
}

internal data class NotificationText(
    val title: String,
    val summary: String,
    val expanded: List<String>,
    val emphasis: String,
    val subtext: String? = null
)

internal fun notificationText(
    current: PeriodText?,
    next: PeriodText?,
    review: PeriodText?,
    remaining: Int,
    upcomingBreak: PeriodText? = null
): NotificationText {
    val details = mutableListOf<String>()
    val title: String
    val summary: String
    var subtext: String? = null
    when {
        review != null -> {
            title = "Were you in ${review.title}?"
            summary = review.hours
            details.add(summary)
            if (current != null) details.add("Now · ${current.title} until ${current.end}")
        }
        current != null -> {
            title = "${current.title} · Ends ${current.end}"
            summary = next?.nextLine ?: current.hours
            subtext = current.mark.takeIf { it.isNotEmpty() }
            details.add(current.hours)
        }
        else -> {
            val upcoming = requireNotNull(next)
            title = "Up next · ${upcoming.title}"
            summary = upcoming.hours
            details.add(summary)
        }
    }
    if (upcomingBreak != null) details.add("${upcomingBreak.title} · ${upcomingBreak.hours}")
    val highlight = if (current != null || review != null) next?.nextLine else null
    if (highlight != null) details.add(highlight)
    if (remaining > 0) details.add("$remaining unmarked · Tap to review")
    return NotificationText(title, summary, details, highlight ?: summary, subtext)
}
