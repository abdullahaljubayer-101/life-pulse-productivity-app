#!/usr/bin/env bash
# Runs the phone tests on the emulator that is open now. GitHub Actions calls it, see .github/workflows/android.yml.
set -euo pipefail

app=com.abdullahaljubayer.lifepulse
mkdir -p results
# Also when a test fails, because then the log is needed most.
save_log() {
  adb logcat -d > results/phone-log.txt
  echo "Crashes on the phone, if there were any:"
  adb logcat -d -b crash | grep --max-count 60 . || true
}
trap save_log EXIT

run() { maestro test --test-output-dir results "$@"; }

# On a busy machine, Android's own apps can be slow and show "isn't responding" on top of the app.
adb shell settings put global hide_error_dialogs 1

echo "App for the emulator, with the API on this machine"
adb install apks/life-pulse-test-emulator.apk
adb logcat --clear
run --env THEME=light mobile/tests/welcome.yaml
adb shell cmd uimode night yes
run --env THEME=dark mobile/tests/welcome.yaml
adb shell cmd uimode night no

echo "Native packages"
# The app makes this channel through Expo Notifications when it starts.
adb shell dumpsys notification | grep --max-count 1 "mId='reminders'"
# LiveKit writes to the log when its native part starts.
adb logcat -d | grep --ignore-case --max-count 5 webrtc

echo "App for phones, the file that people install"
# This emulator can also run the code for ARM phones.
adb shell getprop ro.product.cpu.abilist
adb uninstall "$app"
adb install apks/life-pulse-test-phones.apk
run mobile/tests/phone-file.yaml
