- ✅ **The Android app no longer crashes when it opens, and GitHub opens it before it can be published** (24 Dec 2026, branch and
  thread `android-open-crash`, Sonnet 5.6, effort medium; begun on Opus 5.6): the app now declares a screen that Google's library
  always reaches for. Every Android build installs the app on an emulator and opens it twice; a crash stops the run before there is
  anything to download. No rules or access change.
