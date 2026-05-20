#!/bin/sh
## Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
# Created by: Christian Larcomb
# This file is part of PubSub and is licensed under the GNU AGPLv3.
# See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

echo "CAGen | ##########################################################"
echo "CAGen | # Name:"
echo "CAGen | #   uncopy.sh"
echo "CAGen | # Description:"
echo "CAGen | #   Removal all certs/keys from corresponding directories."
echo "CAGen | ##########################################################"

SCRIPT_DIR=$(cd -- "$(dirname -- "$0")" 2>/dev/null && pwd)
CLI_ROOT_DIR="$SCRIPT_DIR/../../client"
API_ROOT_DIR="$SCRIPT_DIR/../../api"
PROXY_ROOT_DIR="$SCRIPT_DIR/../../proxy"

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

remove_if_present() {
  if [ -e "$1" ] || [ -L "$1" ]; then
    rm -f "$1"
  fi
}


echo ""
echo "########################################"
echo "# Phase 1: Removing certs for API nodes."
echo "########################################"

# Iterate over each API dir and remove copied certs.
for api_dir in $API_DIRS; do
  echo "Removing certs in: $api_dir"

  remove_if_present "$api_dir/_certs_/ca/cert.pem"
  remove_if_present "$api_dir/_certs_/client/cert.pem"
  remove_if_present "$api_dir/_certs_/server/cert.pem"
  remove_if_present "$api_dir/_certs_/server/key.pem"
done


echo ""
echo "##########################################"
echo "# Phase 2: Removing certs for client node."
echo "##########################################"

remove_if_present "$CLI_ROOT_DIR/_certs_/ca/cert.pem"
remove_if_present "$CLI_ROOT_DIR/_certs_/client/cert.pem"
remove_if_present "$CLI_ROOT_DIR/_certs_/client/key.pem"
remove_if_present "$CLI_ROOT_DIR/_certs_/server/cert.pem"

echo ""
echo "#########################################"
echo "# Phase 3: Removing certs for proxy node."
echo "#########################################"

remove_if_present "$PROXY_ROOT_DIR/certs/cert.pem"
remove_if_present "$PROXY_ROOT_DIR/certs/key.pem"

echo ""
echo "########################"
echo "# Cert removal Complete!"
echo "########################"