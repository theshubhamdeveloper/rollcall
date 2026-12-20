package app.rollcall.student

// Run with NotificationText.kt on the JVM. No Android device is needed.
fun main() {
    val now = PeriodText("PIC", "8:45 AM", "10:45 AM", "208")
    val next = PeriodText("AMS", "10:45 AM", "11:45 AM", "202")
    val live = notificationText(now, next, null, 2)
    check(live.title == "PIC (208) · Ends 10:45 AM")
    check(live.summary == "Next · AMS (202) · 10:45 AM")
    check(live.emphasis == live.summary && live.expanded[1] == live.emphasis)
    check(live.expanded.first() == "8:45 AM – 10:45 AM")
    check(live.expanded.last().contains("2 unmarked"))

    val lunch = PeriodText("Lunch", "10:45 AM", "11:15 AM")
    val afterLunch = notificationText(now.copy(mark = "Present"), next.copy(start = "11:15 AM"), null, 0, lunch)
    check(afterLunch.subtext == "Present")
    check(afterLunch.summary.contains("AMS"))
    check(afterLunch.expanded[1] == "Lunch · 10:45 AM – 11:15 AM")

    val hidden = notificationText(now.copy(room = ""), next.copy(room = "", day = "Mon"), null, 0)
    check(hidden.title == "PIC · Ends 10:45 AM")
    check(hidden.summary == "Next · AMS · Mon 10:45 AM")
    val last = notificationText(now, null, null, 0)
    check(last.summary == now.hours && last.expanded == listOf(now.hours))
    val waiting = notificationText(null, next, null, 0)
    check(waiting.title == "Up next · AMS (202)" && waiting.summary == next.hours)
    val review = notificationText(null, null, now.copy(day = "Fri"), 0)
    check(review.title == "Were you in PIC (208)?" && review.summary.startsWith("Fri "))
    println(live.title)
    println(live.summary)
    println("Notification text checks passed")
}
