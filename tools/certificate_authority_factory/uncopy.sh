#---------
## Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
# Created by: Christian Larcomb
# This file is part of PubSub and is licensed under the GNU AGPLv3.
# See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.
#--------
#!/bin/bash

echo "CAGen | ##########################################################"
echo "CAGen | # Name:"
echo "CAGen | #   uncopy.sh"
echo "CAGen | # Description:"
echo "CAGen | #   Removal all certs/keys from corresponding directories."
echo "CAGen | ##########################################################"

SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" &> /dev/null && pwd )"
CERTS_DIR=$SCRIPT_DIR/dev_certs
CLI_ROOT_DIR=$SCRIPT_DIR/../../client
API_ROOT_DIR=$SCRIPT_DIR/../../api

API_DIR_ARRAY=(
  $API_ROOT_DIR/cdnin
  $API_ROOT_DIR/chat
  $API_ROOT_DIR/core
  $API_ROOT_DIR/crypto
  $API_ROOT_DIR/mdbin
  $API_ROOT_DIR/mdbui
  $API_ROOT_DIR/session
  $API_ROOT_DIR/voice
  $API_ROOT_DIR/wallet
)


echo ""
echo "########################################"
echo "# Phase 1: Removing certs for API nodes."
echo "########################################"

# Iterate over each API dir, define _certs_ dir, sym link certs.
for api_dir in "${API_DIR_ARRAY[@]}"; do
  echo "Removing certs in: $api_dir"

  if [ -L $api_dir/_certs_/ca/cert.pem ]; then
    cd $api_dir/_certs_/ca
    rm cert.pem
  fi

  if [ -L $api_dir/_certs_/client/cert.pem ]; then
    cd $api_dir/_certs_/client
    rm cert.pem
  fi

  if [ -L $api_dir/_certs_/server/cert.pem ]; then
    cd $api_dir/_certs_/server 
    rm cert.pem
  fi

  if [ -L $api_dir/_certs_/server/key.pem ]; then
    cd $api_dir/_certs_/server 
    rm key.pem
  fi
done


echo ""
echo "##########################################"
echo "# Phase 2: Removing certs for client node."
echo "##########################################"

if [ -L $CLI_ROOT_DIR/_certs_/ca/cert.pem ]; then
  cd $CLI_ROOT_DIR/_certs_/ca
  rm cert.pem
fi

if [ -L $CLI_ROOT_DIR/_certs_/client/cert.pem ]; then
  cd $CLI_ROOT_DIR/_certs_/client
  rm cert.pem
fi

if [ -L $CLI_ROOT_DIR/_certs_/client/key.pem ]; then
  cd $CLI_ROOT_DIR/_certs_/client 
  rm key.pem
fi

if [ -L $CLI_ROOT_DIR/_certs_/server/cert.pem ]; then
  cd $CLI_ROOT_DIR/_certs_/server 
  rm cert.pem
fi

echo ""
echo "########################"
echo "# Cert removal Complete!"
echo "########################"