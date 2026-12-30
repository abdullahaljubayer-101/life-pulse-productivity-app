#!/usr/bin/env bash
# Opens the app in Expo Go on an iPhone simulator, like on a real phone.
set -euo pipefail
source mobile/tests/ios.sh

go=host.exp.Exponent

# Installs the Expo Go of this SDK and opens the project in it.
(cd mobile && CI=1 EXPO_PUBLIC_API_URL=http://localhost:3001 npx expo start --go --ios > ../results/expo.txt 2>&1) &
for _ in $(seq 240); do
  if xcrun simctl get_app_container booted "$go" > /dev/null 2>&1; then break; fi
  sleep 1
done

run --env APP_ID="$go" --env THEME=light mobile/tests/expo-go.yaml
cat results/expo.txt
