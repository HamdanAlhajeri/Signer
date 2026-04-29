#!/bin/sh
set -e

CLIENT_PORT="${CLIENT_PORT:-3000}"
SERVER_PORT="${SERVER_PORT:-5000}"

export PORT="$SERVER_PORT"
export NODE_ENV="${NODE_ENV:-production}"

cd /app
exec concurrently --kill-others --names "server,client" \
  "cd server && npm run start" \
  "cd client && serve -s build -l ${CLIENT_PORT}"
