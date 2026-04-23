#!/bin/sh
## Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
# Created by: Christian Larcomb
# This file is part of PubSub and is licensed under the GNU AGPLv3.
# See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

echo "CAGen | ################################################"
echo "CAGen | # Name:"
echo "CAGen | #   copy.sh"
echo "CAGen | # Description:"
echo "CAGen | #   Copies certs into corresponding directories."
echo "CAGen | ################################################"

SCRIPT_DIR=$(cd -- "$(dirname -- "$0")" 2>/dev/null && pwd)
CERTS_DIR="$SCRIPT_DIR/dev_certs"
CLI_ROOT_DIR="$SCRIPT_DIR/../../client"
API_ROOT_DIR="$SCRIPT_DIR/../../api"
PROXY_ROOT_DIR="$SCRIPT_DIR/../../proxy"

# Space-separated list for POSIX sh (instead of bash arrays)
API_DIRS="
$API_ROOT_DIR/cdnin
$API_ROOT_DIR/chat
$API_ROOT_DIR/core
$API_ROOT_DIR/crypto
$API_ROOT_DIR/mdbin
$API_ROOT_DIR/session
$API_ROOT_DIR/stream
$API_ROOT_DIR/payin
"

echo ""
echo "#####################################"
echo "# Phase 1: Copying certs for API nodes."
echo "#####################################"

# Iterate over each API dir, define _certs_ dir, copy certs.
for api_dir in $API_DIRS; do
  echo "Adding _certs_ dirs to: $api_dir"

  mkdir -p "$api_dir/_certs_/ca" "$api_dir/_certs_/client" "$api_dir/_certs_/server"

  if [ -f "$CERTS_DIR/ca/CA.pem" ]; then
    cd "$api_dir/_certs_/ca" || exit 1
    cp "$CERTS_DIR/ca/CA.pem" ./cert.pem
  fi

  if [ -f "$CERTS_DIR/client/cert.pem" ]; then
    cd "$api_dir/_certs_/client" || exit 1
    cp "$CERTS_DIR/client/cert.pem" ./cert.pem
  fi

  if [ -f "$CERTS_DIR/server/cert.pem" ]; then
    cd "$api_dir/_certs_/server" || exit 1
    cp "$CERTS_DIR/server/cert.pem" ./cert.pem
  fi

  if [ -f "$CERTS_DIR/server/key.pem" ]; then
    cd "$api_dir/_certs_/server" || exit 1
    cp "$CERTS_DIR/server/key.pem" ./key.pem
  fi
done

echo ""
echo "#######################################"
echo "# Phase 2: Copying certs for client node."
echo "#######################################"

# For client, reference directory exactly
echo "Adding _certs_ dirs to: $CLI_ROOT_DIR"
mkdir -p "$CLI_ROOT_DIR/_certs_/ca" "$CLI_ROOT_DIR/_certs_/client" "$CLI_ROOT_DIR/_certs_/server"

if [ -f "$CERTS_DIR/ca/CA.pem" ]; then
  cd "$CLI_ROOT_DIR/_certs_/ca" || exit 1
  cp "$CERTS_DIR/ca/CA.pem" ./cert.pem
fi

if [ -f "$CERTS_DIR/client/cert.pem" ]; then
  cd "$CLI_ROOT_DIR/_certs_/client" || exit 1
  cp "$CERTS_DIR/client/cert.pem" ./cert.pem
fi

if [ -f "$CERTS_DIR/client/key.pem" ]; then
  cd "$CLI_ROOT_DIR/_certs_/client" || exit 1
  cp "$CERTS_DIR/client/key.pem" ./key.pem
fi

if [ -f "$CERTS_DIR/server/cert.pem" ]; then
  cd "$CLI_ROOT_DIR/_certs_/server" || exit 1
  cp "$CERTS_DIR/server/cert.pem" ./cert.pem
fi

echo ""
echo "#######################################"
echo "# Phase 3: Copying certs for proxy node."
echo "#######################################"
# Assuming proxy dir is sibling to the script's dir
mkdir -p "$PROXY_ROOT_DIR/certs"

if [ -f "$CERTS_DIR/server/cert.pem" ]; then
  cp "$CERTS_DIR/server/cert.pem" "$PROXY_ROOT_DIR/certs/"
  echo "CAGen | Copied cert.pem to '$PROXY_ROOT_DIR/certs'"
else
  echo "CAGen | Error: $CERTS_DIR/server/cert.pem not found; cannot copy to proxy"
  exit 1
fi

if [ -f "$CERTS_DIR/server/key.pem" ]; then
  cp "$CERTS_DIR/server/key.pem" "$PROXY_ROOT_DIR/certs/"
  echo "CAGen | Copied key.pem to '$PROXY_ROOT_DIR/certs'"
else
  echo "CAGen | Error: $CERTS_DIR/server/key.pem not found; cannot copy to proxy"
  exit 1
fi

echo "CAGen | Copied cert.pem and key.pem to '$PROXY_ROOT_DIR/certs'"

echo ""
echo "#####################"
echo "# Cert copy Complete!"
echo "#####################"
