#!/usr/bin/env bash
# Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
# Created by: Christian Larcomb
# This file is part of PubSub and is licensed under the GNU AGPLv3.
# See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

set -euo pipefail

##
# Minimal peer management for WireGuard server configs.
# - Adds a peer to /etc/wireguard/<iface>.conf and restarts wg-quick@<iface>
# - Removes a peer by PublicKey match and restarts wg-quick@<iface>
#
# This intentionally avoids clever parsing; it operates on standard [Peer] blocks.
##

require_root() {
  if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
    echo "ERROR: run as root (use: sudo bash $0)" >&2
    exit 1
  fi
}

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

restart_wg() {
  local iface="$1"
  systemctl restart "wg-quick@${iface}"
  wg show
}

add_peer() {
  local conf="$1"
  local iface="$2"

  local pub allowed
  prompt pub "Peer PublicKey (base64, single line)"
  if ! echo "$pub" | grep -Eq '^[A-Za-z0-9+/]{43}=$'; then
    echo "ERROR: public key format doesn't look like WireGuard base64." >&2
    exit 2
  fi
  prompt allowed "AllowedIPs for this peer (CIDR, /32 typical; can be multiple comma-separated)" "10.200.0.3/32"

  if grep -Fq "PublicKey = ${pub}" "$conf"; then
    echo "ERROR: peer already exists in $conf" >&2
    exit 2
  fi

  cat >> "$conf" <<EOF

[Peer]
PublicKey = ${pub}
AllowedIPs = ${allowed}
EOF

  echo
  echo "Peer appended. Restarting wg-quick@${iface} ..."
  restart_wg "$iface"
}

remove_peer() {
  local conf="$1"
  local iface="$2"

  local pub
  prompt pub "Peer PublicKey to remove"
  if ! grep -Fq "PublicKey = ${pub}" "$conf"; then
    echo "ERROR: peer not found in $conf" >&2
    exit 2
  fi

  if ! confirm "Remove peer blocks matching PublicKey = ${pub}?"; then
    echo "Aborting."
    exit 0
  fi

  # Remove the [Peer] block containing this PublicKey line.
  # This assumes standard formatting: [Peer] ... PublicKey = ... ... (until next blank line + [Peer] or EOF)
  awk -v key="PublicKey = ${pub}" '
    BEGIN { in_peer=0; drop_peer=0 }
    /^\[Peer\]/ { in_peer=1; drop_peer=0; block_start=NR }
    {
      if (in_peer && $0 ~ key) drop_peer=1
    }
    # End of peer block: blank line OR next [Peer] OR EOF is handled by logic below
    /^\[Peer\]/ && NR!=block_start {
      # handled above
    }
    {
      if (in_peer && /^\s*$/) {
        if (drop_peer) {
          # drop block (do not print blank separator)
          in_peer=0; drop_peer=0; next
        } else {
          in_peer=0
        }
      }
      if (!drop_peer) print
    }
  ' "$conf" > "${conf}.tmp"

  mv "${conf}.tmp" "$conf"

  echo
  echo "Peer removed. Restarting wg-quick@${iface} ..."
  restart_wg "$iface"
}

main() {
  require_root
  ensure_cmd wg
  ensure_cmd systemctl

  local iface="wg0"
  prompt iface "WireGuard interface name" "$iface"

  local conf="/etc/wireguard/${iface}.conf"
  if [[ ! -f "$conf" ]]; then
    echo "ERROR: config not found: $conf" >&2
    exit 1
  fi

  echo
  echo "Config: $conf"
  echo "Choose action:"
  echo "  1) add peer"
  echo "  2) remove peer"
  echo "  3) show status (wg show)"
  echo
  local choice=""
  read -r -p "Select [1-3]: " choice

  case "$choice" in
    1) add_peer "$conf" "$iface" ;;
    2) remove_peer "$conf" "$iface" ;;
    3) wg show ;;
    *) echo "Invalid choice." >&2; exit 2 ;;
  esac
}

main "$@"


