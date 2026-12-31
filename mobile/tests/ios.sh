# What both iPhone tests need. The scripts read this file with "source".

mkdir -p results
save_log() {
  xcrun simctl io booted screenshot results/last-moment.png || true
  xcrun simctl spawn booted log show --last 10m --style compact --predicate 'process == "LifePulse" OR process == "Expo Go"' > results/phone-log.txt || true
  grep --ignore-case --max-count 40 -E "fatal|exception|error:" results/phone-log.txt || true
  echo "What iOS did with notifications:"
  xcrun simctl spawn booted log show --last 10m --style compact \
    --predicate 'subsystem == "com.apple.UserNotifications" AND (eventMessage CONTAINS "lifepulse" OR eventMessage CONTAINS "Exponent")' > results/notification-log.txt || true
  cut -c1-250 results/notification-log.txt | tail -n 60
}
finish() {
  local result=$?
  save_log
  if [ -n "$failed" ]; then echo "::error::Failed:$failed"; exit 1; fi
  exit "$result"
}
trap finish EXIT

# When one story fails, the others still run. So one start shows everything that is wrong.
failed=""
run() { maestro test --test-output-dir results "$@" || failed="$failed ${*: -1}"; }

# The simulator cannot list its notifications, but the part of iOS that shows them writes to the log. Takes the id of the app.
wait_for_reminder() {
  for _ in $(seq 6); do
    xcrun simctl spawn booted log show --last 3m --style compact \
      --predicate "process == \"SpringBoard\" AND category CONTAINS \"otification\" AND eventMessage CONTAINS \"$1\"" > results/reminder-log.txt
    if grep --ignore-case --max-count 5 "deliver" results/reminder-log.txt; then return; fi
    sleep 5
  done
  echo "The reminder did not come"
  tail -n 40 results/reminder-log.txt
  return 1
}

set_theme() { xcrun simctl ui booted appearance "$1"; }

xcrun simctl boot "iPhone 17"
xcrun simctl bootstatus "iPhone 17" -b
