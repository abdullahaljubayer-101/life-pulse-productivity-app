# What the tests in Expo Go need on both systems. The scripts read this file with "source".

# Expo keeps running in the background. Without this, the job would wait for it until its time is up.
trap 'pkill -f "expo start" || true; cat results/expo.txt; save_log' EXIT

# Installs the Expo Go of this SDK and opens the app in it, like a person who scans the code. Takes the options of Expo.
# On a busy machine, a phone that has just started can be too slow for Expo, and then Expo gives up. So it gets three tries.
open_in_expo_go() {
  for try in 1 2 3; do
    echo "Try $try"
    (cd mobile && CI=1 npx expo start --go "$@" > ../results/expo.txt 2>&1) &
    local expo=$!
    for _ in $(seq 240); do
      # Expo writes this when the phone has asked for the app and got it.
      if grep --quiet " Bundled " results/expo.txt; then return; fi
      if ! kill -0 "$expo" 2> /dev/null; then break; fi
      sleep 1
    done
    cat results/expo.txt
    pkill -f "expo start" || true
    wait "$expo" || true
  done
  echo "Expo Go did not open the app"
  return 1
}
