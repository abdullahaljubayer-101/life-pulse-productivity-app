#!/usr/bin/env bash
# Starts the API of this commit on this machine, for the phone tests. Its data is only in memory, and its emails are files.
set -euo pipefail

npm run build --workspace backend
# The phone asks port 3001. There, helper.mjs passes everything on, so the tests can stop the internet.
PORT=3003 nohup npm run start --workspace backend > api.log 2>&1 &
API_PORT=3003 nohup node mobile/tests/helper.mjs > helper.log 2>&1 &
curl --silent --show-error --fail --retry 20 --retry-delay 1 --retry-all-errors http://localhost:3001/api/health
