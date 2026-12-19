#!/bin/sh
set -eu

db_path="${DATABASE_URL:-/data/tokenledger.db}"
db_dir="$(dirname "$db_path")"
mkdir -p "$db_dir"

./node_modules/.bin/drizzle-kit migrate

exec ./node_modules/.bin/next start --hostname 0.0.0.0 --port "${PORT:-3000}"
