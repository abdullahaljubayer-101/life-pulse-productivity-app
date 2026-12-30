#!/usr/bin/env bash
# Opens the app in Expo Go on an iPhone simulator, like on a real phone.
set -euo pipefail
source mobile/tests/ios.sh

go=host.exp.Exponent

# Expo keeps running in the background. Without this, the job would wait for it until its time is up.
trap 'pkill -f "expo start" || true; cat results/expo.txt; save_log' EXIT

# Installs the Expo Go of this SDK and opens the project in it.
(cd mobile && CI=1 EXPO_PUBLIC_API_URL=http://localhost:3001 npx expo start --go --localhost --ios > ../results/expo.txt 2>&1) &
for _ in $(seq 240); do
  if xcrun simctl get_app_container booted "$go" > /dev/null 2>&1; then break; fi
  sleep 1
done

run --env APP_ID="$go" mobile/tests/expo-go.yaml
run --env APP_ID="$go" --env REMINDER_PICTURE=expo-go-5-reminder-permission mobile/tests/reminder.yaml
sleep 6
# The simulator cannot list its notifications, so a picture shows the reminder.
xcrun simctl io booted screenshot results/expo-go-6-reminder-shown.png
