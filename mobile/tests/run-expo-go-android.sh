#!/usr/bin/env bash
# Opens the app in Expo Go on the emulator that is open now, like on a real phone.
set -euo pipefail
export EXPO_PUBLIC_API_URL=http://10.0.2.2:3001
bash mobile/tests/prepare-expo.sh android
source mobile/tests/android.sh
source mobile/tests/expo-go.sh

go=host.exp.exponent
open_in_expo_go --android

run --env APP_ID="$go" mobile/tests/expo-go.yaml
run --env APP_ID="$go" --env REMINDER_PICTURE=expo-go-5-reminder-permission mobile/tests/reminder.yaml
wait_for_reminder "This is your test reminder" 60
adb exec-out screencap -p > results/expo-go-6-reminder-shown.png
