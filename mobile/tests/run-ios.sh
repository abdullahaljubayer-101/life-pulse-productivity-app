#!/usr/bin/env bash
# Uses the installed app on an iPhone simulator. GitHub Actions calls it, see .github/workflows/ios.yml.
set -euo pipefail
source mobile/tests/ios.sh

app=com.abdullahaljubayer.lifepulse

xcrun simctl install booted LifePulse.app
for theme in light dark; do
  set_theme "$theme"
  run --env APP_ID="$app" --env THEME="$theme" --env BUILD_KEY="$EXPO_PUBLIC_BUILD_KEY" mobile/tests/main.yaml
  run --env APP_ID="$app" --env THEME="$theme" mobile/tests/accounts.yaml
  run --env APP_ID="$app" --env THEME="$theme" mobile/tests/plans.yaml
  run --env APP_ID="$app" --env THEME="$theme" mobile/tests/habits-money.yaml
done
set_theme light

echo "Very big letters, for people with weak eyes"
xcrun simctl ui booted content_size accessibility-extra-large
run --env APP_ID="$app" mobile/tests/big-text.yaml
xcrun simctl ui booted content_size large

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
  run --env APP_ID="$app" --env NOW="$(date +%H:%M)" --env STARTED="$(date +%s)" "mobile/tests/$1-reminder.yaml"
  wanted "$1-reminder" || return 0
  xcrun simctl terminate booted "$app"
  # The simulator does not tell when a reminder has come, so the story itself looks for it on the screen.
  maestro test --test-output-dir results --env APP_ID="$app" --env KIND="$1" --env TEXT="$2" mobile/tests/reminder-open.yaml || {
    failed="$failed $1-reminder-open"
    echo "On the screen:"
    maestro hierarchy --compact | cut -c1-300 || true
  }
}
echo "The reminders of a to-do and of a habit, with a closed app"
tap_reminder todo "Mark as done"
tap_reminder habit "Longest streak.*"
