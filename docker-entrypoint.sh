#!/bin/sh
set -eu

register="./scripts/register-paths.cjs"
core_entry="dist/core/apps/core/src/main.js"
api_entry="dist/api/apps/api/src/main.js"

case "${APP_MODE:-all}" in
  core) exec node -r "$register" "$core_entry" ;;
  api) exec node -r "$register" "$api_entry" ;;
  all) ;;
  *) echo "APP_MODE must be all, core, or api." >&2; exit 2 ;;
esac

core_pid=
api_pid=
stop_children() {
  if [ -n "$api_pid" ]; then kill -TERM "$api_pid" 2>/dev/null || true; fi
  if [ -n "$core_pid" ]; then kill -TERM "$core_pid" 2>/dev/null || true; fi
  if [ -n "$api_pid" ]; then wait "$api_pid" || true; fi
  if [ -n "$core_pid" ]; then wait "$core_pid" || true; fi
}
trap 'exit 143' TERM
trap 'exit 130' INT
trap stop_children EXIT

node dist/core/drizzle/migrate.js
node -r "$register" "$core_entry" &
core_pid=$!
node ./scripts/wait-for-core.cjs
node -r "$register" "$api_entry" &
api_pid=$!

while kill -0 "$core_pid" 2>/dev/null && kill -0 "$api_pid" 2>/dev/null; do
  sleep 1
done
if kill -0 "$core_pid" 2>/dev/null; then
  wait "$api_pid"
else
  wait "$core_pid"
fi
