#!/bin/sh
set -eu

echo "Applying database migrations..."
npx prisma migrate deploy

node dist/worker.js &
exec node dist/server.js
