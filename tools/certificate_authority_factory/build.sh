#!/bin/sh
# Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
# Created by: Christian Larcomb
# This file is part of PubSub and is licensed under the GNU AGPLv3.
# See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

# Exit on error for critical commands
set -e

# Script Header
echo "CAGen | ##################################################################"
echo "CAGen | # Name:"
echo "CAGen | #   build.sh"
echo "CAGen | # Description:"
echo "CAGen | #   Certificate Authority Creation & Certificate Generation Script"
echo "CAGen | ##################################################################"

# Verify openssl is available
if ! command -v openssl >/dev/null 2>&1; then
  echo "CAGen | Error: openssl command not found. Cannot generate certificates."
  exit 1
fi

# Retrieving relative dir to executed script (POSIX)
SCRIPT_DIR=$(cd -- "$(dirname -- "$0")" 2>/dev/null && pwd)

# Vars to define generated file + dynamic IP provide
IP_TO_PROVIDE_TO_LOCALHOST_EXT_FILE=
LEAF_CERT_DAYS=397
CERT_COMMON_NAME=local-ps-dev-server
CERT_EXTENDED_KEY_USAGE=serverAuth

# Function to validate if a string is a valid IPv4 address
# Returns 0 (success) if valid, 1 (failure) if invalid
is_valid_ip() {
  # Uses ERE (grep -E) to validate 0-255 per octet.
  # Accepts: 0.0.0.0 ... 255.255.255.255
  [ -n "${1:-}" ] || return 1

  if ! command -v grep >/dev/null 2>&1; then
    # If grep isn't available, treat as invalid (caller will skip IP.2)
    return 1
  fi

  # shellcheck disable=SC2016
  local octet='(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])'
  printf '%s' "$1" | grep -Eq "^${octet}\.${octet}\.${octet}\.${octet}$"
}

generateLocalhostExtFile() {
  # Defining heredoc file
  # Only add IP.2 if we have a valid IP address
  if [ -n "$IP_TO_PROVIDE_TO_LOCALHOST_EXT_FILE" ] && is_valid_ip "$IP_TO_PROVIDE_TO_LOCALHOST_EXT_FILE"; then
    cat > localhost.ext <<EOF
authorityKeyIdentifier = keyid,issuer
basicConstraints = critical, CA:FALSE
keyUsage = critical, digitalSignature, keyEncipherment
extendedKeyUsage = $CERT_EXTENDED_KEY_USAGE
subjectAltName = @alt_names

[alt_names]
DNS.1 = localhost
IP.1 = 127.0.0.1
IP.2 = $IP_TO_PROVIDE_TO_LOCALHOST_EXT_FILE
EOF
  else
    # If IP is invalid or empty, skip IP.2
    if [ -n "$IP_TO_PROVIDE_TO_LOCALHOST_EXT_FILE" ]; then
      echo "CAGen | Warning: '$IP_TO_PROVIDE_TO_LOCALHOST_EXT_FILE' is not a valid IP address, skipping IP.2 in SAN"
    fi
    cat > localhost.ext <<EOF
authorityKeyIdentifier = keyid,issuer
basicConstraints = critical, CA:FALSE
keyUsage = critical, digitalSignature, keyEncipherment
extendedKeyUsage = $CERT_EXTENDED_KEY_USAGE
subjectAltName = @alt_names

[alt_names]
DNS.1 = localhost
IP.1 = 127.0.0.1
EOF
  fi

  # Output file contents
  echo "CAGen | Generated localhost.ext files contents:"
  echo "CAGen | ---------------------"
  cat localhost.ext
  echo "CAGen | ---------------------"
  echo "CAGen | Continuing..."
}

generateServerPrivateKeyAndCertificate() {
  # Generate Localhost.ext file
  echo "CAGen | PKC | Step 1: Generating localhost.ext file..."
  generateLocalhostExtFile


  # Generate a private key
  echo "CAGen | PKC | Step 2: Generating private key."
  openssl genrsa \
    -passout file:$SCRIPT_DIR/temp_passphrase.txt \
    -out localhost.key \
    -des3 2048

  # Generate Certificate Signing Request (CSR) using key.
  # Provide localhost.key for signing.
  # Pass is default PS development passphrase.
  # Asks for certificate details country, state, etc.
  echo "CAGen | PKC | Step 3: Generating certificate signing request..."
  openssl req -new \
    -key localhost.key \
    -passin "pass:$GEN_PASS_PHRASE" \
    -out localhost.csr \
    -subj "/C=US/ST=Delaware/L=Dover/O=PubSub/OU=./CN=$CERT_COMMON_NAME"


  # Using the local CA and generated CSR, sign the local server certificate.
  # Use the passphrase that you chose for the CA KEY in Step 1. (auto-passed)
  echo "CAGen | PKC | Step 4: Generating signed certificate..."
  openssl x509 -req \
    -in localhost.csr \
    -CA $SCRIPT_DIR/dev_certs/ca/CA.pem \
    -CAkey $SCRIPT_DIR/dev_certs/ca/CA.key \
    -CAcreateserial \
    -days "$LEAF_CERT_DAYS" \
    -sha256 \
    -passin "pass:$GEN_PASS_PHRASE" \
    -extfile localhost.ext \
    -out cert.pem


  # Output a decrypted key for usage by Express nodes.
  echo "CAGen | PKC | Step 5: Generating decrpyted key out file (key.pem):"
  openssl rsa \
    -passin "pass:$GEN_PASS_PHRASE" \
    -in localhost.key \
    -out key.pem

  echo "CAGen | PKC | Done! Signed certificate and key generated."
}


main() {
  ###################
  # Phase 0: Env Prep
  ###################
  # Create/Navigate to directories and clear for creation/regeneration
  mkdir -p "$SCRIPT_DIR/dev_certs/ca"
  cd "$SCRIPT_DIR/dev_certs/ca" || exit 1
  rm -f ./* 2>/dev/null || true

  mkdir -p "$SCRIPT_DIR/dev_certs/client"
  cd "$SCRIPT_DIR/dev_certs/client" || exit 1
  rm -f ./* 2>/dev/null || true

  mkdir -p "$SCRIPT_DIR/dev_certs/server"
  cd "$SCRIPT_DIR/dev_certs/server" || exit 1
  rm -f ./* 2>/dev/null || true

  # Generate temporary CA/cert passphrase
  cd "$SCRIPT_DIR" || exit 1
  GEN_PASS_PHRASE=$(openssl rand -base64 48)
  # Do not print passphrase to stdout (keeps logs clean)
  echo "$GEN_PASS_PHRASE" > temp_passphrase.txt

  cat > ca.cnf <<EOF
[req]
distinguished_name = req_distinguished_name
x509_extensions = v3_ca
prompt = no

[req_distinguished_name]
C = US
ST = Delaware
L = Dover
O = PubSub
OU = .
CN = local-ps-cert-auth

[v3_ca]
basicConstraints = critical, CA:TRUE
keyUsage = critical, keyCertSign, cRLSign
subjectKeyIdentifier = hash
EOF

  ###################
  # Phase 1: Build CA
  ###################

  # Navigate to directory where to place CA key/certs
  cd "$SCRIPT_DIR/dev_certs/ca/" || exit 1

  # Generate CA private key
  # Providing passphrase via stdin
  # genrsa can leverage files for passphrases - pointing to temp gen pass
  echo "CAGen | Main | Step 1: Building Certificate Authority"
  openssl genrsa \
    -out CA.key \
    -passout file:$SCRIPT_DIR/temp_passphrase.txt \
    -des3 2048

  # Generate root CA certificate using that key (valid for 10 years)
  # Providing passphrase via stdin
  # req requires input - providing the passphrase as generated
  echo "CAGen | Main | Step 2: Generate CA pem file."
  openssl req \
    -new \
    -sha256 \
    -days 3650 \
    -nodes \
    -x509 \
    -key CA.key \
    -passin "pass:$GEN_PASS_PHRASE" \
    -out CA.pem \
    -config "$SCRIPT_DIR/ca.cnf" \
    -extensions v3_ca \
    -subj "/C=US/ST=Delaware/L=Dover/O=PubSub/OU=./CN=local-ps-cert-auth"

  #########################################################
  # Phase 2: Generate Server Certificate + Sign by local CA
  #########################################################
  echo "CAGen | Main | Step 3: Generate Server Certificate + Sign by local CA"
  cd "$SCRIPT_DIR/dev_certs/server" || exit 1
  # Prefer caller-provided IP for SAN (makes this script CI-friendly)
  # Set via: CA_IP_SAN=<ip> sh build.sh
  IP_TO_PROVIDE_TO_LOCALHOST_EXT_FILE="${CA_IP_SAN:-}"
  if [ -z "$IP_TO_PROVIDE_TO_LOCALHOST_EXT_FILE" ]; then
    OS=$(uname 2>/dev/null || echo "")
    if [ "$OS" = "Darwin" ] && command -v ipconfig >/dev/null 2>&1; then
      IP_TO_PROVIDE_TO_LOCALHOST_EXT_FILE=$(ipconfig getifaddr en0 2>/dev/null || true)
    elif command -v hostname >/dev/null 2>&1; then
      IP_TO_PROVIDE_TO_LOCALHOST_EXT_FILE=$(hostname -I 2>/dev/null | awk '{print $1}')
    fi
  fi
  
  # Validate the IP if provided
  if [ -n "$IP_TO_PROVIDE_TO_LOCALHOST_EXT_FILE" ] && ! is_valid_ip "$IP_TO_PROVIDE_TO_LOCALHOST_EXT_FILE"; then
    echo "CAGen | Warning: '$IP_TO_PROVIDE_TO_LOCALHOST_EXT_FILE' is not a valid IP address (may be a hostname)"
    echo "CAGen | Certificate will be generated without this IP in SAN (only localhost/127.0.0.1 will be included)"
    IP_TO_PROVIDE_TO_LOCALHOST_EXT_FILE=""
  fi
  
  if [ -z "$IP_TO_PROVIDE_TO_LOCALHOST_EXT_FILE" ]; then
    echo "CAGen | Info: No valid IP provided for SAN; certificate will include only localhost/127.0.0.1"
  else
    echo "CAGen | Using IP for SAN: $IP_TO_PROVIDE_TO_LOCALHOST_EXT_FILE"
  fi
  CERT_COMMON_NAME=local-ps-dev-server
  CERT_EXTENDED_KEY_USAGE=serverAuth
  generateServerPrivateKeyAndCertificate

  # DONE! 
  # The key.pem and cert.pem can now be passed to the Express node via configuration object with 'key' and 'cert' tokens.
  # REMINDER: If the Express app is providing the xml data to the client, then updating your local browser to include the
  #           CA.pem file is sufficient. If the application requires client-side authentication as well, the below steps
  #           are required!

  #########################################################
  # Phase 3: Generate Client Certificate + Sign by local CA
  #########################################################
  echo "CAGen | Main | Step 4: Generate client Certificate + Sign by local CA"
  cd "$SCRIPT_DIR/dev_certs/client" || exit 1
  echo "IP_TO_PROVIDE_TO_LOCALHOST_EXT_FILE: $IP_TO_PROVIDE_TO_LOCALHOST_EXT_FILE"
  CERT_COMMON_NAME=local-ps-dev-client
  CERT_EXTENDED_KEY_USAGE=clientAuth
  generateServerPrivateKeyAndCertificate

  #########################################################
  # CLEANUP
  #########################################################
  cd "$SCRIPT_DIR" || exit 1
  rm -f temp_passphrase.txt
  rm -f ca.cnf
  cd "$SCRIPT_DIR/dev_certs/ca" && rm -f CA.srl
  cd "$SCRIPT_DIR/dev_certs/server" && rm -f localhost.csr localhost.ext localhost.key
  cd "$SCRIPT_DIR/dev_certs/client" && rm -f localhost.csr localhost.ext localhost.key
}

# Calling main to run
main
