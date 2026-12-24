#!/usr/bin/env bash
# Opens the built Android app twice on an Android emulator and fails if it crashes, so an app that cannot open is never published.
# Used by .github/workflows/build-android.yml (docs/ANDROID.md). It needs a Linux machine with KVM and ANDROID_HOME, as GitHub's have.
# Run: bash tools/android-open-test.sh out/ChurchHub.apk
set -euo pipefail

APK=${1:?which .apk?}
APP=org.christchurchhowick.churchhub
IMAGE='system-images;android-34;google_apis;x86_64'   # this one comes with Chrome, which draws the app
WORK=$(mktemp -d)
export ANDROID_SERIAL=emulator-5554 ANDROID_AVD_HOME="$WORK/avd"
mkdir -p "$ANDROID_AVD_HOME"
TOOLS="$ANDROID_HOME/cmdline-tools/latest/bin"
ADB="$ANDROID_HOME/platform-tools/adb"
EMU=

stop() { echo "::error::$1"; exit 1; }
tidy() { if [ -n "$EMU" ]; then kill "$EMU" 2>/dev/null || true; wait "$EMU" 2>/dev/null || true; fi; rm -rf "$WORK"; }
trap tidy EXIT

[ -f "$APK" ] || stop "$APK is not there."

echo "Getting the emulator ready"
if [ ! -w /dev/kvm ]; then sudo chmod 666 /dev/kvm || stop "This machine cannot run an Android emulator (no KVM)."; fi
for try in 1 2 3; do
  if (set +o pipefail; yes 2>/dev/null | "$TOOLS/sdkmanager" --install emulator platform-tools "$IMAGE" > "$WORK/sdk.log" 2>&1); then break; fi
  [ "$try" -lt 3 ] || { tail -20 "$WORK/sdk.log"; stop "The Android emulator could not be downloaded. Run this again."; }
  sleep 10
done
echo no | "$TOOLS/avdmanager" create avd --force --name open-test --package "$IMAGE" --device pixel_5 > /dev/null

"$ANDROID_HOME/emulator/emulator" -avd open-test -port 5554 -no-window -no-audio -no-boot-anim -no-snapshot \
  -gpu swiftshader_indirect -camera-back none -camera-front none > "$WORK/emulator.log" 2>&1 &
EMU=$!
booted=
for _ in $(seq 1 120); do
  kill -0 "$EMU" 2>/dev/null || break
  if [ "$(timeout 10 "$ADB" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; then booted=1; break; fi
  sleep 3
done
[ -n "$booted" ] || { tail -30 "$WORK/emulator.log"; stop "The Android emulator did not start. Run this again."; }
sleep 10
timeout 60 "$ADB" shell pm path com.android.chrome > /dev/null || stop "This emulator has no Chrome, so the test would not be a fair one."
timeout 180 "$ADB" install -r "$APK"

open_once() {
  local log="$WORK/open-$1.txt"
  echo "Opening the app, time $1"
  timeout 30 "$ADB" logcat -b all -c || true
  timeout 60 "$ADB" shell am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER \
    -n "$APP/com.google.androidbrowserhelper.trusted.LauncherActivity"
  sleep 20
  timeout 60 "$ADB" logcat -b main,system,crash -d > "$log"
  # The process is named on the line after "FATAL EXCEPTION".
  if grep -A 2 'FATAL EXCEPTION' "$log" | grep -q "Process: $APP[,: ]"; then
    grep -A 14 'FATAL EXCEPTION' "$log" | head -40
    stop "The Android app crashed when it was opened (time $1). It must not be published."
  fi
  # A quiet log only means something if the app really started and got as far as choosing its web address.
  grep -q "Start proc [0-9]*:$APP/" "$log" || stop "The Android app did not start (time $1)."
  grep -q 'TWALauncherActivity.*Using url from' "$log" || stop "The Android app started but did not go on to open the website (time $1)."
  echo "Time $1: it opened and did not crash."
}

open_once 1
"$ADB" shell input keyevent KEYCODE_HOME
"$ADB" shell am force-stop "$APP"
sleep 3
open_once 2
echo "::notice title=Android app::Opened twice on an Android emulator without crashing."
