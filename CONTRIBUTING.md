# Contributing to Rollcall

Follow the setup in the [README](README.md#try-it). Keep each pull request focused on one change and use a short branch name. For a bug fix, explain how to reproduce the issue, what you expected and what you tested.

Use made-up records in screenshots. Keep personal attendance backups, signing keys and passwords out of issues and commits. Report security problems privately to the maintainer.

## Where to make changes

- Attendance calculations live in `src/lib/model.ts`. Add a regression test whenever you change the math.
- Before changing the backup format, check that Rollcall can still open a backup from the previous release.
- Check the shadcn-svelte registry before adding a control. Keep theme colors in `src/app.css`.
- Edit Android files in `android/`. The build script copies them into the generated Tauri project, so edits there can disappear on the next build.

## Before you open a pull request

Run `bun run test`, `bun run check`, `bun run build` and `cargo test --manifest-path src-tauri/Cargo.toml`.

For UI changes, install Chromium with `bunx playwright install chromium`. Run `bun run test:mobile` after `bun run build` so the test loads your latest changes.

For Android changes, test on a phone with notifications allowed, then try again with permission denied. Include the Android version in your pull request.

## Build for Android

Install Bun, Rust, JDK 21 and the [Tauri Android prerequisites](https://v2.tauri.app/start/prerequisites/). Set `JAVA_HOME` and `ANDROID_HOME` and put `sdkmanager` on your path. Run these commands from the project root.

```sh
bun install --frozen-lockfile
sdkmanager "platform-tools" "platforms;android-37.0" "platforms;android-36" "build-tools;36.0.0" "ndk;28.2.13676358"
export NDK_HOME="$ANDROID_HOME/ndk/28.2.13676358"
rustup target add aarch64-linux-android
bun run android:setup
bun run apk
```

The ARM64 debug APK is under `src-tauri/gen/android/app/build/outputs/apk/`. Use the same signing key for updates. Export a backup before switching keys.

Maintainers can run **Actions → Android APK → Run workflow** manually. It checks the app and builds one ARM64 debug APK, available for three days. Pushes and pull requests don’t trigger builds.

## Preparing a release

Test reminders, widget actions, backup restoration and upgrades on a phone. Update the versions in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`, check the Android version code and update the changelog. Follow [Tauri’s Android signing guide](https://v2.tauri.app/distribute/sign/android/). Keep a private offline copy of the signing key. Verify the signed APK with `apksigner` and publish it with its SHA-256 checksum under the matching release tag.

### In-app Android updates

Publish a stable GitHub release tagged `vX.Y.Z` with a signed asset named `Rollcall-X.Y.Z-arm64.apk`. The APK version name must match the tag without the `v`, and its version code must increase. Use the same application ID and signing key as the previous release. Check that GitHub lists a SHA-256 digest for the uploaded APK. Put the short, user-facing changes at the top of the release notes.

Before shipping, test an upgrade between two builds signed with the same key. Mark a class, download the update, approve the Android installer and check the mark after reopening. Also try declining the install permission. Never use a debug key for public releases.
