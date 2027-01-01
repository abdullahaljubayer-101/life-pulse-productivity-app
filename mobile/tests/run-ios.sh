#!/usr/bin/env bash
# Uses the installed app on an iPhone simulator. GitHub Actions calls it, see .github/workflows/ios.yml.
set -euo pipefail
source mobile/tests/ios.sh

app=com.abdullahaljubayer.lifepulse

xcrun simctl install booted LifePulse.app
# One story in three parts, because Maestro cannot restart a phone. Takes the theme.
offline() {
  wanted offline || return 0
  try_twice offline offline_parts "$1"
  curl --silent "http://localhost:3002/internet?is=on"
}
offline_parts() {
  story --env APP_ID="$app" --env THEME="$1" mobile/tests/offline.yaml || return 1
  restart_phone
  story --env APP_ID="$app" --env THEME="$1" mobile/tests/offline-back.yaml || return 1
  story --env APP_ID="$app" --env THEME="$1" mobile/tests/offline-login.yaml
}

for theme in light dark; do
  set_theme "$theme"
  run --env APP_ID="$app" --env THEME="$theme" --env BUILD_KEY="$EXPO_PUBLIC_BUILD_KEY" mobile/tests/main.yaml
  run --env APP_ID="$app" --env THEME="$theme" mobile/tests/accounts.yaml
  run --env APP_ID="$app" --env THEME="$theme" mobile/tests/plans.yaml
  run --env APP_ID="$app" --env THEME="$theme" mobile/tests/habits-money.yaml
  for story in groups chat chat-more; do run --env APP_ID="$app" --env THEME="$theme" "mobile/tests/$story.yaml"; done
  # A story that has failed can leave the phone without internet.
  curl --silent "http://localhost:3002/internet?is=on"
  offline "$theme"
done
set_theme light

echo "Very big letters, for people with weak eyes"
xcrun simctl ui booted content_size accessibility-extra-large
run --env APP_ID="$app" mobile/tests/big-text.yaml
run --env APP_ID="$app" mobile/tests/offline-big.yaml
run --env APP_ID="$app" mobile/tests/groups-big.yaml
xcrun simctl ui booted content_size large

echo "An account with as many plans as the API allows"
run --env APP_ID="$app" mobile/tests/full-account.yaml
curl --silent "http://localhost:3002/internet?is=on"

echo "A new password for an email that nobody has"
run --env APP_ID="$app" mobile/tests/forgot.yaml

echo "A photo and the share menu"
run --env APP_ID="$app" mobile/tests/phone-parts.yaml

echo "A reminder that the phone makes itself"
run --env APP_ID="$app" mobile/tests/open-phone-page.yaml
run --env APP_ID="$app" --env REMINDER_PICTURE=reminder-1-permission mobile/tests/reminder.yaml
if wanted reminder; then wait_for_reminder "$app"; fi

# Takes the kind, and a text that is only on the page that the reminder opens.
tap_reminder() {
  wanted "$1-reminder" || return 0
  try_twice "$1-reminder" plan_and_open "$@"
}
plan_and_open() {
  story --env APP_ID="$app" --env NOW="$(date +%H:%M)" --env STARTED="$(date +%s)" "mobile/tests/$1-reminder.yaml" || return 1
  xcrun simctl terminate booted "$app"
  # The simulator does not tell when a reminder has come, so the story itself looks for it on the screen.
  story --env APP_ID="$app" --env KIND="$1" --env TEXT="$2" mobile/tests/reminder-open.yaml
}
echo "The reminders of a to-do and of a habit, with a closed app"
tap_reminder todo "Mark as done"
tap_reminder habit "Longest streak.*"
