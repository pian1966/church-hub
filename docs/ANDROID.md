# Church & Trellis for Android

The Android app is **the website, installed** (Google calls this a *Trusted Web Activity*). The phone's own browser (usually
Chrome) shows **https://app.churchandtrellis.com** full screen, under the Church & Trellis icon. It has no screens of its own,
so new features appear in it straight away; its only code of its own clears what the older app left on the phone. It can
receive the website's notifications, which the older app never could
(notifications themselves are a later step).

Download link for members: **https://github.com/pian1966/church-hub/releases/download/android/ChurchHub.apk**

## What you do (once, to give people the new app)

Do these in order. **Merging does not give anyone the new app** – only step 3 does.

1. **Wait a few minutes after the merge.** The website publishes its link file. To check it, open
   **https://app.churchandtrellis.com/.well-known/assetlinks.json** – you should see a short block with
   `org.christchurchhowick.churchhub` in it.
2. **Try it on your own Android phone.**
   - On the phone, sign in to GitHub in the browser and open
     **https://github.com/pian1966/church-hub/actions/workflows/build-android.yml**.
   - Tap the newest green run on **main**, then under **Artifacts** tap **ChurchHub-test-build**. It downloads a zip file: open it,
     then tap **ChurchHub.apk** and **Install**.
   - Open Church & Trellis. **There must be no address bar** at the top. Then try the list under "Try these on a real phone".
3. **Publish it.** On a computer, open the same Actions page → **Run workflow** → **Run workflow** (the green button). When the run
   has a green tick, the download link above gives the new app, and the older app offers it under **About → Check for updates**.
4. **Tell people** what will happen (below).

### What to tell people

- **Before you update, open the old app once with internet.** Anything you changed without internet is sent then. A change still
  waiting in the old app does not move to the new one: the first time the new app opens, it is **deleted** with the rest of what
  the old app kept on the phone, and cannot be got back.
- Install the new app over the old one (tap **ChurchHub.apk**, then **Install**). If Android asks, allow your browser to install
  apps; if Play Protect warns you, tap **More details → Install anyway**.
- **You sign in once more.** The app now shares its sign-in with Chrome: if you are already signed in to Church & Trellis in
  Chrome, the app opens signed in. **Signing out in one signs you out of both.**
- **If you used the fingerprint or face lock, switch it on again** (**Me → Keep it private on this phone**). Until you do, the app is
  not locked.

### If an address bar shows at the top of the app

The phone could not match the app with the website. Check, in this order:

1. The address in step 1 above opens and shows the block. If it says "not found", tell Claude.
2. The phone had internet the first time the app was opened. Close the app completely and open it again.
3. If the app came from the **Play Store**, Google signed it with its own key: that key's fingerprint must be in the file too
   ([PLAY-STORE.md](PLAY-STORE.md), "The second fingerprint"). Ask Claude to add it.

The app still works with the address bar showing; it only looks like a web page.

The first time it opens, Chrome may also show a short note saying the app is running in Chrome. That is normal.

A long press on the app's icon may show **Site Settings**. That is normal: it opens the browser's settings for Church & Trellis
(notifications and other permissions).

### A phone with no suitable browser

If no browser on the phone can show a website as an app, Church & Trellis opens in an ordinary browser tab. It works, but the
phone shows no notifications from the app. Installing or updating Chrome fixes it.

## The older app and this one

Everything the older app did for the website, and how it happens now:

| The older app did | Now |
|---|---|
| Showed the website full screen | The same, drawn by the phone's browser |
| Kept people signed in, and their language | The browser keeps them. Everyone signs in once more, and the sign-in is shared with Chrome |
| **Sign in with Google** through Android's own account picker | The website's ordinary Google sign-in |
| Choosing a file or photo, and offering the camera | The browser's own chooser, which offers the camera for a picture |
| Downloads (CSV, a data export, Archive files, roster PDF), saved in Downloads with an **Open** button | The browser saves them in Downloads and shows its own "open" message |
| Links to other sites, email, phone numbers | Email, phone and WhatsApp links open their own app. Other sites open over the app, with a bar to close them |
| Reloaded after 10 minutes in the background | **Lost.** Church records still arrive live, and the website offers **Update now** when there is a newer version |
| Its own "You're offline" screen with **Try again** | The website's own offline copy, which opens without internet |
| Back button: closed an open window first, then went back a page | **Partly lost.** Back goes back a page (which also closes the window) |
| Back button on the first screen asked "Leave Church & Trellis?" | The website asks it, as it does in any browser |
| Fingerprint, face and screen lock through Android's window | The browser's own lock. **Switch it on once more.** It needs no particular app version |
| The microphone, through Android's speech window | The browser's speech recognition. It asks to use the microphone once |
| Showed the app's version under **About**, and offered a newer app there | **Lost** in the new app. The Play Store updates it by itself; a downloaded app is updated from the download link |
| Counted as "Android app" under Usage | Counted as "Added to the home screen" |
| Could not print | The browser can print |

### Try these on a real phone

These cannot be tried by GitHub: no address bar; sign in with Google, and with the email link; add a photo with the camera and
from the gallery; download a roster PDF and open it; a phone number, email and WhatsApp link; the back button; switch on the
fingerprint lock, leave the app and come back; the microphone in a name box; open it with no internet.

### What happens to the old app's saved copy

The old app kept its own sign-in, an offline copy of church records and any change still waiting, in its private storage. The
first time the new app opens, it deletes them. Nothing else is touched: what Chrome keeps, and files you saved in Downloads,
stay.

To see it on your own phone (GitHub cannot): install the old app, sign in and look around; look at its size under Android
**Settings → Apps → Church & Trellis → Storage**; install the new one **over** it (do not uninstall first); open it once; then
look at the size again. It should be much smaller.

## The signing key (done once, October 2026)

Android only installs updates signed with the same key. Church & Trellis's key is the file **ChurchHub-ANDROID_KEYSTORE.txt**,
saved on GitHub as the secret `ANDROID_KEYSTORE`
(**https://github.com/pian1966/church-hub/settings/secrets/actions**). **Keep a safe copy** in the church's own private storage:
GitHub never shows a saved secret again. If it is lost, a new key can be made, but everyone then has to uninstall the app and
install it again, and the fingerprint in the website's link file must change. Never paste the key into a chat or into the
repository.

The key's **fingerprint** is public. Every build prints it (on the run's summary) and checks that
`.well-known/assetlinks.json` names it.

**iPhones:** there is no App Store app. Open **https://app.churchandtrellis.com/** in **Safari** → **Share** → **Add to Home
Screen** → **Add**.

## For developers

`android/` holds no screens: `AndroidManifest.xml` sets up Google's `androidbrowserhelper` (`LauncherActivity`, with a Custom Tabs
fallback), `DelegationService` (the TrustedWebActivityService that shows the website's notifications), the permission activity
for Android 13's question, `ManageDataLauncherActivity` (the app crashes without it), and the status-bar icon `ic_notification.xml`. compileSdk and targetSdk 36. The web address is in the
manifest and in `strings.xml` (`asset_statements`); the website's side is `.well-known/assetlinks.json`, which
`tools/publish-site.js` publishes (every other name starting with a dot is left out).

The only Java is the clean-up of the older app's files: `ChurchAndTrellisApp` starts `OldAppCleanup` off the main thread each
time the app starts, until nothing on its named list is left (the note is `no_backup/old_app_cleared`). The list, and what
`androidbrowserhelper` keeps and must stay, are in `OldAppCleanup.java`: check both when the library's version changes. Backups
and phone-to-phone copies leave the old folders out (`res/xml/backup_rules.xml`, `data_extraction_rules.xml`). Its tests
(`android/app/src/test`) run in the Android build.

`.github/workflows/build-android.yml` builds `ChurchHub.apk` and `ChurchHub.aab` on a pull request and on main, and publishes the
`.apk` on the Releases page only when run by hand. **GitHub opens the app before publishing it:** every run installs the `.apk` on
an Android emulator and opens it twice (`tools/android-open-test.sh`). If it crashes, the run stops, so there is no test copy and
nothing is published. This checks only that it opens without crashing, not how it looks: the list under "Try these on a real
phone" still needs a phone.

The website still holds the older app's bridge (`window.ChurchHubApp`: `js/biolock.js`, `js/app.js`, `js/store.js`, `js/voice.js`
and the download paths) for phones that have not updated. It can be removed once none are left.
