package app.rollcall.student

private val stable = Regex("v?([0-9]{1,6})\\.([0-9]{1,6})\\.([0-9]{1,6})")

fun newerRelease(tag: String, installed: String): Boolean {
    fun parts(value: String) = stable.matchEntire(value)?.groupValues?.drop(1)?.map { it.toInt() }
    val next = parts(tag) ?: return false
    val current = parts(installed) ?: return false
    for (i in next.indices) if (next[i] != current[i]) return next[i] > current[i]
    return false
}

fun matchesApk(name: String, tag: String): Boolean =
    stable.matches(tag) && name.equals("Rollcall-${tag.removePrefix("v")}-arm64.apk", ignoreCase = true)

fun checkDue(last: Long, now: Long) = last <= 0 || now < last || now - last >= 86_400_000L
