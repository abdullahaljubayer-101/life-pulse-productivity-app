#!/usr/bin/env bash
# Runs the phone tests on the emulator that is open now. GitHub Actions calls it, see .github/workflows/android.yml.
set -euo pipefail

app=com.abdullahaljubayer.lifepulse
apks=$(find apks -name '*.apk')
mkdir -p screenshots

echo "::group::App for the emulator, with the API on this machine"
adb install "$(grep emulator <<< "$apks")"
adb logcat --clear
maestro test --env THEME=light mobile/tests/welcome.yaml
adb logcat -d > screenshots/log.txt

adb shell cmd uimode night yes
maestro test --env THEME=dark mobile/tests/welcome.yaml
adb shell cmd uimode night no
echo "::endgroup::"

echo "::group::Native packages"
# The app makes this channel through Expo Notifications when it starts.
adb shell dumpsys notification | grep "mId='reminders'"
# LiveKit writes this line when its native part is loaded.
grep -i -m 5 webrtc screenshots/log.txt
echo "::endgroup::"

echo "::group::App for phones, the file that people install"
adb shell getprop ro.product.cpu.abilist
adb uninstall "$app"
adb install "$(grep phones <<< "$apks")"
maestro test mobile/tests/phone-file.yaml
echo "::endgroup::"
