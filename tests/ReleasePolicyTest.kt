package app.rollcall.student

fun main() {
    check(newerRelease("v0.10.0", "0.9.9"))
    check(newerRelease("1.0.0", "0.9.9"))
    check(!newerRelease("v0.1.0", "0.1.0"))
    check(!newerRelease("v0.2.99", "0.3.0"))
    check(!newerRelease("v1.0.0-beta", "0.1.0"))
    check(matchesApk("Rollcall-0.2.0-arm64.apk", "v0.2.0"))
    for (name in listOf("../Rollcall-0.2.0-arm64.apk", "Rollcall-0.2.0-arm64-debug.apk", "Rollcall-0.1.0-arm64.apk"))
        check(!matchesApk(name, "v0.2.0"))
    check(checkDue(0, 100))
    check(!checkDue(100, 86_400_099))
    check(checkDue(100, 86_400_100))
    check(checkDue(100, 99))
    println("Release selection and daily check tests passed")
}
