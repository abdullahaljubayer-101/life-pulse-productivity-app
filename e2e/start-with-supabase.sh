#!/usr/bin/env bash
# Starts the API with the test servers of Supabase, for the browser tests. See backend/tests/supabase/project.ts.
set -euo pipefail
settings=$(mktemp)
node backend/tests/supabase/project.ts > "$settings" &
trap 'kill $! 2>/dev/null; rm -f "$settings"' EXIT
until grep -q PUBLISHABLE "$settings"; do
  kill -0 $!
  sleep 0.2
done
set -a
# shellcheck source=/dev/null
source "$settings"
set +a
npm start --workspace backend
