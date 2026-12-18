#!/bin/sh
set -eu

if [ "${1:-}" = "node" ] && [ "${2:-}" = "dist/server.js" ]; then
  echo "Applying database migrations..."
  npx prisma migrate deploy
fi

exec "$@"
