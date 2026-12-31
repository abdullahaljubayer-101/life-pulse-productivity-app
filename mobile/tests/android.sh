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
  if [ -n "$failed" ]; then echo "::error::Failed:$failed"; exit 1; fi
  exit "$result"
}
trap finish EXIT

# When one story fails, the others still run. So one start shows everything that is wrong.
failed=""
run() { maestro test --test-output-dir results "$@" || failed="$failed ${*: -1}"; }

set_theme() { adb shell cmd uimode night "$([ "$1" = dark ] && echo yes || echo no)"; }

wait_for_reminder() {
  for _ in $(seq 60); do
    if adb shell dumpsys notification --noredact | grep --max-count 1 "This is your test reminder"; then return; fi
    sleep 1
  done
  echo "The reminder did not come"
  return 1
}

# On a busy machine, Android's own apps can be slow and show "isn't responding" on top of the app.
adb shell settings put global hide_error_dialogs 1
# This closes such a message that came before.
adb shell am force-stop com.google.android.apps.nexuslauncher
