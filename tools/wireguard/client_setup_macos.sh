#!/usr/bin/env bash
# Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
# Created by: Christian Larcomb
# This file is part of PubSub and is licensed under the GNU AGPLv3.
# See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

set -euo pipefail

##
# Interactive WireGuard client setup for macOS using wg-quick (no App Store required).
# - Ensures wireguard-tools is installed (via brew if available)
# - Can generate a new client keypair
# - Writes a config to ~/.wireguard/<name>.conf
# - Optionally brings the tunnel up/down
##

prompt() {
  local var_name="$1"
  local text="$2"
  local default="${3:-}"
  local value=""

  if [[ -n "$default" ]]; then
    read -r -p "$text [$default]: " value
    value="${value:-$default}"
  else
    read -r -p "$text: " value
  fi

  printf -v "$var_name" '%s' "$value"
}

confirm() {
  local text="$1"
  local ans=""
  read -r -p "$text [y/N]: " ans
  [[ "${ans,,}" == "y" || "${ans,,}" == "yes" ]]
}

ensure_cmd() {
  local cmd="$1"
  command -v "$cmd" >/dev/null 2>&1 || { echo "ERROR: missing command: $cmd" >&2; exit 1; }
}

main() {
  echo
  echo "== WireGuard client setup (macOS, wg-quick) =="
  echo

  if ! command -v wg >/dev/null 2>&1; then
    if command -v brew >/dev/null 2>&1; then
      echo "wireguard-tools not found. Installing via brew..."
      brew install wireguard-tools
    else
      echo "ERROR: wireguard-tools not found and Homebrew is not installed." >&2
      echo "Install Homebrew, then: brew install wireguard-tools" >&2
      exit 1
    fi
  fi

  ensure_cmd wg
  ensure_cmd wg-quick

  local NAME="rc"
  local WG_CLIENT_ADDR="10.200.0.2/32"
  local ENDPOINT_HOST=""
  local ENDPOINT_PORT="51820"
  local SERVER_PUB=""
  local ALLOWED_IPS=""

  prompt NAME "Tunnel name (used as filename under ~/.wireguard)" "$NAME"
  prompt WG_CLIENT_ADDR "Client WireGuard address (CIDR)" "$WG_CLIENT_ADDR"
  prompt ENDPOINT_HOST "Server public IP or DNS (Endpoint host)"
  prompt ENDPOINT_PORT "Server WireGuard UDP port" "$ENDPOINT_PORT"
  prompt ALLOWED_IPS "AllowedIPs (what routes via VPN; example: 10.0.0.92/32)"

  echo
  echo "Server public key is required."
  prompt SERVER_PUB "Paste SERVER_PUBLIC_KEY"
  if ! echo "$SERVER_PUB" | grep -Eq '^[A-Za-z0-9+/]{43}=$'; then
    echo "ERROR: server public key format doesn't look like WireGuard base64." >&2
    exit 2
  fi

  mkdir -p "${HOME}/.wireguard"
  chmod 700 "${HOME}/.wireguard"

  local KEY_PATH="${HOME}/.wireguard/${NAME}.key"
  local PUB_PATH="${HOME}/.wireguard/${NAME}.pub"
  local CONF_PATH="${HOME}/.wireguard/${NAME}.conf"

  if [[ -f "$CONF_PATH" ]]; then
    echo
    echo "Config already exists: $CONF_PATH"
    if ! confirm "Overwrite it?"; then
      echo "Aborting."
      exit 0
    fi
  fi

  if [[ -f "$KEY_PATH" ]]; then
    echo
    echo "Client key already exists: $KEY_PATH"
    if confirm "Reuse existing client key?"; then
      :
    else
      rm -f "$KEY_PATH" "$PUB_PATH"
    fi
  fi

  if [[ ! -f "$KEY_PATH" ]]; then
    echo
    echo "Generating client keypair..."
    umask 077
    wg genkey > "$KEY_PATH"
    wg pubkey < "$KEY_PATH" > "$PUB_PATH"
  fi

  echo
  echo "Client public key (paste this into the server peer list):"
  cat "$PUB_PATH"
  echo

  local CLIENT_PRIV
  CLIENT_PRIV="$(cat "$KEY_PATH")"

  cat > "$CONF_PATH" <<EOF
[Interface]
Address = ${WG_CLIENT_ADDR}
PrivateKey = ${CLIENT_PRIV}

[Peer]
PublicKey = ${SERVER_PUB}
Endpoint = ${ENDPOINT_HOST}:${ENDPOINT_PORT}
AllowedIPs = ${ALLOWED_IPS}
PersistentKeepalive = 25
EOF

  chmod 600 "$CONF_PATH"

  echo
  echo "Wrote: $CONF_PATH"
  echo

  if confirm "Bring tunnel up now? (requires sudo)"; then
    sudo wg-quick up "$CONF_PATH"
    echo
    sudo wg show
  else
    echo "To bring it up later:"
    echo "  sudo wg-quick up $CONF_PATH"
  fi

  echo
  echo "To bring it down:"
  echo "  sudo wg-quick down $CONF_PATH"
}

main "$@"


