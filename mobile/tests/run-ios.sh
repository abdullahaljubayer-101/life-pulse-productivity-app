#!/usr/bin/env bash
# Uses the installed app on an iPhone simulator. GitHub Actions calls it, see .github/workflows/ios.yml.
set -euo pipefail
source mobile/tests/ios.sh

app=com.abdullahaljubayer.lifepulse

xcrun simctl install booted LifePulse.app
for theme in light dark; do
  set_theme "$theme"
  run --env APP_ID="$app" --env THEME="$theme" --env BUILD_KEY="$EXPO_PUBLIC_BUILD_KEY" mobile/tests/main.yaml
done
set_theme light

echo "Very big letters, for people with weak eyes"
xcrun simctl ui booted content_size accessibility-extra-large
run --env APP_ID="$app" mobile/tests/big-text.yaml
xcrun simctl ui booted content_size large

echo "A reminder that the phone makes itself"
run --env APP_ID="$app" mobile/tests/open-phone-page.yaml
run --env APP_ID="$app" --env REMINDER_PICTURE=reminder-1-permission mobile/tests/reminder.yaml
sleep 6
# The simulator cannot list its notifications, so a picture shows the reminder.
xcrun simctl io booted screenshot results/reminder-2-shown.png
