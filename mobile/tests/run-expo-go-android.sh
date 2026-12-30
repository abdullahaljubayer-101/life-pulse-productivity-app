#!/usr/bin/env bash
# Opens the app in Expo Go on the emulator that is open now, like on a real phone.
set -euo pipefail
export EXPO_PUBLIC_API_URL=http://10.0.2.2:3001
bash mobile/tests/prepare-expo.sh android
source mobile/tests/android.sh

go=host.exp.exponent

# Expo keeps running in the background. Without this, the job would wait for it until its time is up.
trap 'pkill -f "expo start" || true; cat results/expo.txt; save_log' EXIT

# Installs the Expo Go of this SDK and opens the project in it.
(cd mobile && CI=1 npx expo start --go --android > ../results/expo.txt 2>&1) &
for _ in $(seq 180); do
  if adb shell pm list packages | grep --quiet "$go"; then break; fi
  sleep 1
done

run --env APP_ID="$go" mobile/tests/expo-go.yaml
run --env APP_ID="$go" --env REMINDER_PICTURE=expo-go-5-reminder-permission mobile/tests/reminder.yaml
wait_for_reminder
adb exec-out screencap -p > results/expo-go-6-reminder-shown.png
