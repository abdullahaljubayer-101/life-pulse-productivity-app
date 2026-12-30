#!/usr/bin/env bash
# Prepares the JavaScript of the app once before Expo Go asks for it. Takes the system, "ios" or "android".
# The first time takes minutes on a machine of GitHub, and Expo Go gives up after one. Metro keeps the result on the disk,
# so the second time is fast.
set -euo pipefail

mkdir -p results
(cd mobile && CI=1 npx expo start --go --localhost > ../results/expo-prepare.txt 2>&1) &
# Waits for the end, because the test starts Expo again at the same address.
trap 'pkill -f "expo start"; wait || true' EXIT

for _ in $(seq 120); do
  if curl --silent --fail http://localhost:8081/status > /dev/null; then break; fi
  sleep 1
done
bundle=$(curl --silent --fail --header "expo-platform: $1" --header "accept: application/json" http://localhost:8081 | jq --raw-output .launchAsset.url)
curl --silent --show-error --fail --max-time 600 --output /dev/null --write-out "Prepared %{size_download} bytes in %{time_total} seconds\n" "$bundle"
