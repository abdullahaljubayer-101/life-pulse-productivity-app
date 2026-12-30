# What both iPhone tests need. The scripts read this file with "source".

mkdir -p results
save_log() {
  xcrun simctl io booted screenshot results/last-moment.png || true
  xcrun simctl spawn booted log show --last 10m --style compact --predicate 'process == "LifePulse" OR process == "Expo Go"' > results/phone-log.txt || true
  grep --ignore-case --max-count 40 -E "fatal|exception|error:" results/phone-log.txt || true
}
trap save_log EXIT

run() { maestro test --test-output-dir results "$@"; }

# The simulator cannot list its notifications, so pictures show the reminder. It stays for a few seconds, and nobody knows
# exactly when it comes on a busy machine.
picture_the_reminder() {
  for number in 1 2 3 4; do
    xcrun simctl io booted screenshot "results/$1-$number.png"
    sleep 2
  done
}

set_theme() { xcrun simctl ui booted appearance "$1"; }

xcrun simctl boot "iPhone 17"
xcrun simctl bootstatus "iPhone 17" -b
