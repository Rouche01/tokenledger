#!/usr/bin/env bash
# nvm-safe wrapper for launchd / cron — Node 26 + npm run cron:tick
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [[ -s "$NVM_DIR/nvm.sh" ]]; then
  # shellcheck disable=SC1091
  . "$NVM_DIR/nvm.sh"
  nvm use 26 >/dev/null
fi

exec npm run cron:tick
