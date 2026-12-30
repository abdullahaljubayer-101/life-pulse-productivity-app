#!/usr/bin/env bash
# Installs Maestro on a machine of GitHub. It reads the files in mobile/tests and uses the app like a person:
# look, tap, wait, take a picture.
set -euo pipefail

version=2.13.0
sha256=ccc536679ed35e3a84b7e9e5c364f2371204c291fb331fec8c00e3e496dda5ff

cd "$RUNNER_TEMP"
curl --silent --show-error --fail --location --retry 3 --output maestro.zip \
  "https://github.com/mobile-dev-inc/maestro/releases/download/cli-$version/maestro.zip"
# Stops here when the file is not the one that was tested before.
echo "$sha256  maestro.zip" | shasum --algorithm 256 --check
unzip -q maestro.zip
echo "$RUNNER_TEMP/maestro/bin" >> "$GITHUB_PATH"
{
  echo "MAESTRO_CLI_NO_ANALYTICS=1"
  echo "MAESTRO_DISABLE_UPDATE_CHECK=true"
  # The first start of the part that controls an iPhone is slow on these machines.
  echo "MAESTRO_DRIVER_STARTUP_TIMEOUT=240000"
} >> "$GITHUB_ENV"
