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
