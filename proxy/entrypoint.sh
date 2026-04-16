#!/bin/sh
# Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
# Created by: Christian Larcomb
# This file is part of PubSub and is licensed under the GNU AGPLv3.
# See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

set -euo pipefail

# remove the stock default site so it doesn't get loaded
rm -f /etc/nginx/conf.d/default.conf

# Ensuring valid address is avail
: "${API_CLIENT_ADDR:?missing}" \
  "${API_CLIENT_PORT:?missing}" \
  "${API_CORE_ADDR:?missing}" \
  "${API_CORE_PORT:?missing}" \
  "${API_STREAM_ADDR:?missing}" \
  "${API_STREAM_PORT:?missing}" \
  "${API_SESSION_ADDR:?missing}" \
  "${API_SESSION_PORT:?missing}" \
  "${API_CHAT_ADDR:?missing}" \
  "${API_CHAT_PORT:?missing}" \
  "${API_CDN_ADDR:?missing}" \
  "${API_CDN_PORT:?missing}" \
  "${API_PAYIN_ADDR:?missing}" \
  "${API_PAYIN_PORT:?missing}"

# Production DNS mode uses this. Direct/local-dev modes ignore it.
: "${PUBLIC_APP_HOST:=localhost}"

# Replace env vars in template
envsubst '
  $API_CLIENT_ADDR
  $API_CLIENT_PORT
  $API_CORE_ADDR
  $API_CORE_PORT
  $API_STREAM_ADDR
  $API_STREAM_PORT
  $API_SESSION_ADDR
  $API_SESSION_PORT
  $API_CHAT_ADDR
  $API_CHAT_PORT
  $API_CDN_ADDR
  $API_CDN_PORT
  $API_PAYIN_ADDR
  $API_PAYIN_PORT
  $PUBLIC_APP_HOST
' < /etc/nginx/nginx.conf.template > /etc/nginx/nginx.conf

# Log what we're about to do
echo "[entrypoint] ---------------------------------------------------"
echo "[entrypoint] forwarding map:"
echo "[entrypoint]  APP     -> ${PUBLIC_APP_HOST}"
echo "[entrypoint]  CORE    -> core.${PUBLIC_APP_HOST}"
echo "[entrypoint]  STREAM  -> stream.${PUBLIC_APP_HOST}"
echo "[entrypoint]  SESSION -> session.${PUBLIC_APP_HOST}"
echo "[entrypoint]  CHAT    -> chat.${PUBLIC_APP_HOST}"
echo "[entrypoint]  CDN     -> cdn.${PUBLIC_APP_HOST}"
echo "[entrypoint]  PAY     -> pay.${PUBLIC_APP_HOST}"
echo "[entrypoint]  CLIENT  -> ${API_CLIENT_ADDR}:${API_CLIENT_PORT}"
echo "[entrypoint]  CORE    -> ${API_CORE_ADDR}:${API_CORE_PORT}"
echo "[entrypoint]  STREAM  -> ${API_STREAM_ADDR}:${API_STREAM_PORT}"
echo "[entrypoint]  SESSION -> ${API_SESSION_ADDR}:${API_SESSION_PORT}"
echo "[entrypoint]  CHAT    -> ${API_CHAT_ADDR}:${API_CHAT_PORT}"
echo "[entrypoint]  CDN     -> ${API_CDN_ADDR}:${API_CDN_PORT}"
echo "[entrypoint]  PAY     -> ${API_PAYIN_ADDR}:${API_PAYIN_PORT}"
echo "[entrypoint] ---------------------------------------------------"

# Validate config
nginx -t

# Operate NGINX
# Operate NGINX
echo "Starting nginx!"
nginx -g 'daemon off;'
