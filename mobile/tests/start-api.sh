#!/usr/bin/env bash
# Starts the API of this commit on this machine, for the phone tests. Its data is only in memory, and its emails are files.
# With TEST_REALTIME_URL, logins, photos and live messages go through the real servers of Supabase, in Docker. Without it,
# they stay in memory too, and live messages come from live-server.mjs.
set -euo pipefail

npm run build --workspace backend
# The phone asks port 3001. There, helper.mjs passes everything on, so the tests can stop the internet.
if [ -n "${TEST_REALTIME_URL:-}" ]; then
  # An Android emulator finds its machine at this address, and now the machine itself does, too. So the API and the
  # phone can use one address for the photos and the live messages.
  sudo ip address add 10.0.2.2/32 dev lo
  npm run supabase --workspace backend
  SUPABASE_HOST=10.0.2.2 PORT=3003 nohup bash e2e/start-with-supabase.sh > api.log 2>&1 &
else
  (cd backend && PORT=3003 exec nohup node ../mobile/tests/api-with-live.mjs) > api.log 2>&1 &
fi
API_PORT=3003 nohup node mobile/tests/helper.mjs > helper.log 2>&1 &
curl --silent --show-error --fail --retry 120 --retry-delay 1 --retry-all-errors http://localhost:3001/api/health
