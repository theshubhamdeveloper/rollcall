<p align="center">
  <img src="static/logo.svg" alt="" width="76">
</p>
<h1 align="center">Rollcall</h1>
<p align="center"><strong>Can I take Monday off and still keep 75% attendance?</strong></p>
<p align="center">
  <a href="https://github.com/theshubhamdeveloper/rollcall/releases/latest">Download for Android</a> ·
  <a href="CONTRIBUTING.md">Contribute</a> ·
  <a href="https://github.com/theshubhamdeveloper/rollcall/issues">Report a bug</a> ·
  <a href="LICENSE">MIT license</a>
</p>

My college is pretty strict about 75% attendance. Every time I wanted a long weekend, I’d open the timetable, pull out the calculator and do the same maths for every subject. So I made Rollcall.

Take the Monday below. I’m at **82.3% overall** and can miss nine classes. Sounds good, right? Then I see Computer Networks at 11:15. I’m on **15 out of 20** in that one. Miss it and I’m down to **71.4%**.

<p align="center">
  <img src=".github/screenshots/today.png" width="31%" alt="Monday has four lectures, including Computer Networks at 11:15">
  <img src=".github/screenshots/subjects.png" width="31%" alt="Subject breakdown showing Computer Networks at exactly 75%">
  <img src=".github/screenshots/week.png" width="31%" alt="Weekly college timetable with class times and weekday totals">
</p>

**Plan a day off** checks the next seven days for you. Pick your own target, go by overall attendance or keep every subject above the cutoff. Already short? Rollcall tells you how many classes in a row you need to attend.

## When the timetable changes again

- **Saturday follows Monday’s timetable?** Pick Saturday under **One date only** and tap **Copy day**. Next week stays the same.
- **Got a new timetable in the group chat?** Copy the prompt into an AI chat with a cropped photo. Check the changes before saving. You can also enter everything by hand.
- **Forgot to mark attendance?** Catch up in one go, or tap **Present** or **Absent** from the Android notification or home screen widget.

<p align="center">
  <img src=".github/screenshots/one-date.png" width="31%" alt="Copy a weekday, mark a holiday or restore a single date">
  <img src=".github/screenshots/photo.png" width="31%" alt="Review a changed Robotics class time and room in the light theme">
  <img src=".github/screenshots/reminders.png" width="31%" alt="Choose when class notifications appear and what the widget shows">
</p>

## Try it

Download the [latest ARM64 APK](https://github.com/theshubhamdeveloper/rollcall/releases/latest) and open it on your phone. Android may ask you to allow installs from your browser.

Want to contribute? [Build the ARM64 APK](CONTRIBUTING.md#build-for-android) or preview the app in your browser with [Bun](https://bun.sh).

```sh
bun install --frozen-lockfile
bun run dev
```

Start with your attendance totals through yesterday, then add your timetable. Your records stay on your device. No account needed. **Export a backup in Settings before uninstalling or clearing app storage.**

Built with Tauri, Svelte and shadcn-svelte. If your college does attendance differently, [tell me how it works](https://github.com/theshubhamdeveloper/rollcall/issues).

### Android updates

Rollcall checks GitHub daily for stable releases. Tap the update notice to read what changed, then **Download and install**. Android asks for approval and may ask you to allow installs from Rollcall first. You can also check in Settings.

A compatible update keeps your attendance. If you’re switching from a debug build to a release signed with another key, export a backup before uninstalling and restore it after installing the new build.
