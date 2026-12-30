#!/usr/bin/env bash
# Opens the app in Expo Go on an iPhone simulator, like on a real phone.
set -euo pipefail
export EXPO_PUBLIC_API_URL=http://localhost:3001
bash mobile/tests/prepare-expo.sh ios
source mobile/tests/ios.sh
source mobile/tests/expo-go.sh

go=host.exp.Exponent
open_in_expo_go --localhost --ios

run --env APP_ID="$go" mobile/tests/expo-go.yaml
run --env APP_ID="$go" --env REMINDER_PICTURE=expo-go-5-reminder-permission mobile/tests/reminder.yaml
picture_the_reminder expo-go-6-reminder-shown
