#!/bin/sh
# System coverage: unit tests + the HTTP integration and security suites against a
# server running under c8 (without the rate-limit file and ST-17, which need nginx).
# Needs the Docker MySQL on 127.0.0.1:3307 (docker compose up -d mysql).
# Report: docs/testing/coverage/system/index.html
set -e
cd "$(dirname "$0")/.."
OUT=../docs/testing/coverage/system
RAW=$(mktemp -d)
export NODE_V8_COVERAGE=$RAW TZ=Africa/Cairo PORT=${COVERAGE_PORT:-5055}
export MYSQL_HOST=127.0.0.1 MYSQL_PORT=3307 MYSQL_USER=railway MYSQL_PASS=${DB_PASSWORD:-railway123} MYSQL_DATABASE=railway
export JWT_ACCESS_SECRET=coverage-run-secret-0123456789abcdef
# The integration and security suites together need more than the default 20 auth requests.
export AUTH_RATE_LIMIT_MAX=500 COOKIE_SECURE=true # as in the Docker stack (ST-07)

node scripts/coverage-server.js > "$RAW/server.log" 2>&1 &
SERVER=$!
for i in $(seq 1 30); do curl -sf "http://localhost:$PORT/api/health" >/dev/null && break; sleep 0.5; done

API_BASE_URL="http://localhost:$PORT/api" node --test tests/*.test.js || STATUS=$?
kill -INT $SERVER; wait $SERVER || true

npx c8 report --temp-directory "$RAW" --reports-dir "$OUT" --all --src src --include 'src/**' \
  --reporter=html --reporter=text
exit ${STATUS:-0}
