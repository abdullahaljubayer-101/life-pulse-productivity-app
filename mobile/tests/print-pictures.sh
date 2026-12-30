#!/usr/bin/env bash
# Prints the pictures of a test as text, so the log shows them without downloading anything.
# To see one, decode its block with "base64 --decode".
set -euo pipefail

find results -name '*.png' -print0 | sort -z | while IFS= read -r -d '' picture; do
  echo "::group::$(basename "$picture")"
  base64 < "$picture" | tr -d '\n' | fold -w 200
  echo
  echo "::endgroup::"
done
