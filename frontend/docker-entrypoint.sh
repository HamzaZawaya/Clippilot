#!/bin/sh
set -eu
export PORT="${PORT:-80}"
export API_UPSTREAM="${API_UPSTREAM:-api:3001}"
export NGINX_RESOLVER="${NGINX_RESOLVER:-127.0.0.11}"
envsubst '${PORT} ${API_UPSTREAM} ${NGINX_RESOLVER}' < /etc/nginx/default.conf.template > /etc/nginx/conf.d/default.conf
exec nginx -g 'daemon off;'
