#!/usr/bin/env bash
# Uses the installed app on the emulator that is open now. GitHub Actions calls it, see .github/workflows/android.yml.
set -euo pipefail
source mobile/tests/android.sh

app=com.abdullahaljubayer.lifepulse
key() { node mobile/scripts/build-key.mjs android "$@"; }

echo "App for the emulator, with the API on this machine"
adb install apks/life-pulse-test-emulator.apk
# Maestro writes so much that the interesting lines would be gone soon.
adb logcat -G 64M
adb logcat --clear
# One story in three parts, because Maestro cannot restart a phone. Takes the theme.
offline() {
  wanted offline || return 0
  local STORIES="" before="$failed"
  for part in offline offline-back offline-login; do
    run --env APP_ID="$app" --env THEME="$1" "mobile/tests/$part.yaml"
    # Each part needs the one before it.
    if [ "$failed" != "$before" ]; then break; fi
    if [ "$part" = offline ]; then restart_phone; fi
  done
  have_internet
}
have_internet() {
  adb shell cmd connectivity airplane-mode disable
  curl --silent "http://localhost:3002/internet?is=on"
}

for theme in light dark; do
  set_theme "$theme"
  run --env APP_ID="$app" --env THEME="$theme" --env BUILD_KEY="$(key x86_64 http://10.0.2.2:3001)" mobile/tests/main.yaml
  run --env APP_ID="$app" --env THEME="$theme" mobile/tests/accounts.yaml
  run --env APP_ID="$app" --env THEME="$theme" mobile/tests/plans.yaml
  run --env APP_ID="$app" --env THEME="$theme" mobile/tests/habits-money.yaml
  for story in groups chat chat-more; do run --env APP_ID="$app" --env THEME="$theme" "mobile/tests/$story.yaml"; done
  # A story that has failed can leave the phone without internet.
  have_internet
  offline "$theme"
done
set_theme light

echo "Very big letters, for people with weak eyes"
adb shell settings put system font_scale 2.0
run --env APP_ID="$app" mobile/tests/big-text.yaml
run --env APP_ID="$app" mobile/tests/offline-big.yaml
run --env APP_ID="$app" mobile/tests/groups-big.yaml
adb shell settings put system font_scale 1.0

echo "An account with as many plans as the API allows"
run --env APP_ID="$app" mobile/tests/full-account.yaml
curl --silent "http://localhost:3002/internet?is=on"
adb shell cmd connectivity airplane-mode disable

echo "A new password for an email that nobody has"
run --env APP_ID="$app" mobile/tests/forgot.yaml

echo "A photo and the share menu"
run --env APP_ID="$app" mobile/tests/phone-parts.yaml

echo "LiveKit writes to the log when its native part starts"
if wanted main; then adb logcat -d | grep --ignore-case --max-count 5 webrtc; fi

echo "A reminder that the phone makes itself"
run --env APP_ID="$app" mobile/tests/open-phone-page.yaml
run --env APP_ID="$app" --env REMINDER_PICTURE=reminder-1-permission mobile/tests/reminder.yaml
if wanted reminder; then
  wait_for_reminder "This is your test reminder" 60
  adb exec-out screencap -p > results/reminder-2-shown.png
fi

# Takes the kind, and a text that is only on the page that the reminder opens.
tap_reminder() {
  run --env APP_ID="$app" --env NOW="$(adb shell date +%H:%M)" --env STARTED="$(date +%s)" "mobile/tests/$1-reminder.yaml"
  wanted "$1-reminder" || return 0
  adb shell input keyevent KEYCODE_HOME
  adb shell am kill "$app"
  wait_for_reminder Stretch 600
  date
  # First it hangs at the top of the screen for a few seconds. A tap while it moves into the list hits nothing.
  sleep 20
  adb shell cmd statusbar expand-notifications
  sleep 5
  maestro test --test-output-dir results --env APP_ID="$app" --env KIND="$1" --env TEXT="$2" mobile/tests/reminder-open.yaml || {
    failed="$failed $1-reminder-open"
    echo "What Android did after the tap:"
    adb logcat -d -b main,system,events | grep --invert-match UiDevice | grep -E "notification_(clicked|canceled|action)|ActivityTaskManager|$app" \
      | tail -n 60 | cut -c1-400
    adb shell dumpsys activity activities | grep -E "ResumedActivity" || true
  }
}
echo "The reminders of a to-do and of a habit, with a closed app"
tap_reminder todo "Mark as done"
tap_reminder habit "Longest streak.*"

echo "App for phones, the file that people install"
# This emulator can also run the code for ARM phones.
adb uninstall "$app"
adb install apks/life-pulse-test-phones.apk
run --env APP_ID="$app" --env BUILD_KEY="$(key arm64-v8a,armeabi-v7a '')" mobile/tests/phones-file.yaml
