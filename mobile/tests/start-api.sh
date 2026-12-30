#!/usr/bin/env bash
# Starts the API of this commit on this machine, for the phone tests. Its data is only in memory.
set -euo pipefail

npm run build --workspace backend
nohup npm run start --workspace backend > api.log 2>&1 &
curl --silent --show-error --fail --retry 20 --retry-delay 1 --retry-connrefused http://localhost:3001/api/health
