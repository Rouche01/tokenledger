#!/bin/sh
set -eu
set -a
. /opt/tokenledger/.env
set +a
exec /usr/bin/curl -fsS -X POST http://127.0.0.1:8081/api/cron/sync \
  -H "Authorization: Bearer ${TOKENLEDGER_CRON_SECRET}"
