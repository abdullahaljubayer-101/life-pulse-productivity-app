# What both iPhone tests need. The scripts read this file with "source".

mkdir -p results
save_log() {
  xcrun simctl io booted screenshot results/last-moment.png || true
  xcrun simctl spawn booted log show --last 10m --style compact --predicate 'process == "LifePulse" OR process == "Expo Go"' > results/phone-log.txt || true
  # The lines of the tool that looks at the screen would hide the ones of the app.
  grep --invert-match "com.apple.dt.xctest" results/phone-log.txt | grep --ignore-case -E "fatal|exception|error" | cut -c1-300 | tail -n 60 || true
  echo "Requests of the app without an answer:"
  xcrun simctl spawn booted log show --last 40m --style compact \
    --predicate '(process == "LifePulse" OR process == "Expo Go") AND eventMessage CONTAINS "finished with error"' | cut -c1-300 | tail -n 20 || true
  echo "What iOS did with notifications:"
  xcrun simctl spawn booted log show --last 10m --style compact \
    --predicate 'subsystem == "com.apple.UserNotifications" AND (eventMessage CONTAINS "lifepulse" OR eventMessage CONTAINS "Exponent")' > results/notification-log.txt || true
  cut -c1-250 results/notification-log.txt | tail -n 60
}
finish() {
  local result=$?
  save_log
  if [ -n "$failed" ]; then
    echo "The last lines of the API:"
    tail -n 40 api.log | cut -c1-600 || true
    echo "::error::Failed:$failed"
    exit 1
  fi
  exit "$result"
}
trap finish EXIT

# STORIES has the names of the stories to run, like "accounts phone-parts". Without it, all of them run.
wanted() { [ -z "${STORIES:-}" ] || [[ " $STORIES " == *" $1 "* ]]; }

# When one story fails, the others still run, so one start shows everything that is wrong.
# The list of everything on the screen then says why.
failed=""
# The Macs of GitHub sometimes stand still for a minute, and then Maestro itself gives up. So a story has a second try, and
# a warning at the top of the run says that it needed one. Takes the name of the story and the command.
try_twice() {
  local story=$1
  shift
  "$@" && return
  show_screen
  echo "::warning::$story failed and runs once more"
  "$@" && return
  failed="$failed $story"
  show_screen
}
show_screen() {
  echo "On the screen:"
  maestro hierarchy --compact | cut -c1-300 || true
}
story() { maestro test --test-output-dir results "$@"; }
run() {
  local name
  name=$(basename "${*: -1}" .yaml)
  wanted "$name" || return 0
  try_twice "$name" story "$@"
}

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

# Like somebody who switches the phone off and on.
restart_phone() {
  xcrun simctl shutdown "iPhone 17"
  xcrun simctl boot "iPhone 17"
  xcrun simctl bootstatus "iPhone 17" -b
}

set_theme() { xcrun simctl ui booted appearance "$1"; }

xcrun simctl boot "iPhone 17"
xcrun simctl bootstatus "iPhone 17" -b
