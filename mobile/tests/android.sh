# What both Android tests need. The scripts read this file with "source".

mkdir -p results
# Also when a test fails, because then the log is needed most.
save_log() {
  adb exec-out screencap -p > results/last-moment.png || true
  adb logcat -d > results/phone-log.txt
  echo "Crashes on the phone, if there were any:"
  adb logcat -d -b crash | grep --max-count 60 . || true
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
run() {
  local story
  story=$(basename "${*: -1}" .yaml)
  wanted "$story" || return 0
  if maestro test --test-output-dir results "$@"; then return; fi
  failed="$failed $story"
  echo "On the screen:"
  maestro hierarchy --compact | cut -c1-300 || true
}

set_theme() { adb shell cmd uimode night "$([ "$1" = dark ] && echo yes || echo no)"; }

# Takes a text of the reminder, and how many seconds it can take.
wait_for_reminder() {
  for _ in $(seq "$2"); do
    if adb shell dumpsys notification --noredact | grep --max-count 1 "$1"; then return; fi
    sleep 1
  done
  echo "The reminder did not come"
  return 1
}

# Like somebody who switches the phone off and on. The flight mode stays as it was.
restart_phone() {
  adb reboot
  adb wait-for-device
  until [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = 1 ]; do sleep 2; done
  adb shell wm dismiss-keyguard
  sleep 10
}

# On a busy machine, Android's own apps can be slow and show "isn't responding" on top of the app.
adb shell settings put global hide_error_dialogs 1
# This closes such a message that came before.
adb shell am force-stop com.google.android.apps.nexuslauncher
