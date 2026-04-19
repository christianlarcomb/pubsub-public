#!/bin/sh

# Generate a keyfile before launching the docker container
# as the docker container will try to pull the file in.
# Get the directory where this script is located (POSIX-compliant)
SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
KEYFILE_PATH="$SCRIPT_DIR/security.keyfile"

echo "Generating security keyfile in script directory..."
openssl rand -base64 756 > "$KEYFILE_PATH"
chmod 400 "$KEYFILE_PATH"
echo "Done generating security keyfile: $KEYFILE_PATH"
