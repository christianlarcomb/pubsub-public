#!/usr/bin/env bash
# Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
# Created by: Christian Larcomb
# This file is part of PubSub and is licensed under the GNU AGPLv3.
# See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

set -euo pipefail

##
# Interactive WireGuard server setup for Oracle Linux 9.
# - Installs wireguard-tools
# - Generates /etc/wireguard/server.key + server.pub (if missing)
# - Writes /etc/wireguard/wg0.conf (overwrites unless you choose to abort)
# - Enables + starts wg-quick@wg0
# - Optionally restricts app ports to VPN-only using DOCKER-USER (PostUp/PostDown)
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

detect_oracle_linux9() {
  if [[ -r /etc/os-release ]]; then
    # shellcheck disable=SC1091
    . /etc/os-release
    if [[ "${ID:-}" != "ol" ]]; then
      echo "WARN: /etc/os-release ID=${ID:-?} (expected 'ol' for Oracle Linux). Continuing anyway..." >&2
    fi
    if [[ "${VERSION_ID:-}" != 9* ]]; then
      echo "WARN: VERSION_ID=${VERSION_ID:-?} (expected 9.x). Continuing anyway..." >&2
    fi
  else
    echo "WARN: /etc/os-release missing; cannot confirm OS." >&2
  fi
}

ensure_cmd() {
  local cmd="$1"
  command -v "$cmd" >/dev/null 2>&1 || { echo "ERROR: missing command: $cmd" >&2; exit 1; }
}

ensure_firewalld_udp_port_open() {
  local port="$1"

  # Only do anything if firewalld is active.
  if ! systemctl is-active --quiet firewalld; then
    return 0
  fi

  if ! command -v firewall-cmd >/dev/null 2>&1; then
    # firewalld active but firewall-cmd missing is unusual, but handle it.
    echo "firewalld is active but firewall-cmd is missing; installing firewalld tooling..."
    dnf -y install firewalld >/dev/null || true
  fi

  if ! command -v firewall-cmd >/dev/null 2>&1; then
    echo "WARN: firewalld is active but firewall-cmd is still unavailable; cannot open ${port}/udp via firewalld." >&2
    return 0
  fi

  # Determine which zone contains the primary NIC (default route interface).
  local iface zone
  iface="$(ip route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if ($i=="dev") {print $(i+1); exit}}')"

  if [[ -n "$iface" ]]; then
    zone="$(firewall-cmd --get-zone-of-interface="$iface" 2>/dev/null || true)"
  fi

  if [[ -z "${zone:-}" ]]; then
    zone="$(firewall-cmd --get-default-zone 2>/dev/null || true)"
  fi

  if [[ -z "${zone:-}" ]]; then
    echo "WARN: unable to determine firewalld zone; skipping firewalld open for ${port}/udp." >&2
    return 0
  fi

  # Idempotently open port in that zone.
  if firewall-cmd --zone="$zone" --query-port="${port}/udp" >/dev/null 2>&1; then
    echo "firewalld: ${port}/udp already allowed in zone '${zone}' (iface: ${iface:-unknown})."
  else
    echo "firewalld: allowing ${port}/udp in zone '${zone}' (iface: ${iface:-unknown})..."
    firewall-cmd --zone="$zone" --add-port="${port}/udp" --permanent >/dev/null
    firewall-cmd --reload >/dev/null
  fi
}

main() {
  require_root
  detect_oracle_linux9

  echo
  echo "== WireGuard server setup (Oracle Linux 9) =="
  echo

  ensure_cmd dnf
  echo "Installing wireguard-tools..."
  dnf -y install wireguard-tools >/dev/null

  # Module load is harmless if built-in.
  modprobe wireguard 2>/dev/null || true

  ensure_cmd wg
  ensure_cmd wg-quick

  # Defaults (can override via prompts)
  local WG_IF="wg0"
  local WG_PORT="51820"
  local WG_NET="10.200.0.0/24"
  local WG_SERVER_ADDR="10.200.0.1/24"
  local CLIENT_ADDR="10.200.0.2/32"

  prompt WG_IF "WireGuard interface name" "$WG_IF"
  prompt WG_PORT "WireGuard listen port (UDP)" "$WG_PORT"
  prompt WG_NET "WireGuard subnet (CIDR)" "$WG_NET"
  prompt WG_SERVER_ADDR "Server WireGuard address (CIDR)" "$WG_SERVER_ADDR"
  prompt CLIENT_ADDR "First client WireGuard address (CIDR, /32 typical)" "$CLIENT_ADDR"

  echo
  echo "Ensuring ${WG_PORT}/udp is allowed in firewalld (if active)..."
  ensure_firewalld_udp_port_open "$WG_PORT"

  echo
  echo "Enabling IPv4 forwarding..."
  echo 'net.ipv4.ip_forward=1' > /etc/sysctl.d/99-wireguard.conf
  sysctl --system >/dev/null

  echo
  echo "Generating server keypair (if missing)..."
  install -d -m 700 /etc/wireguard
  if [[ ! -f /etc/wireguard/server.key ]]; then
    umask 077
    wg genkey > /etc/wireguard/server.key
  fi
  umask 077
  wg pubkey < /etc/wireguard/server.key > /etc/wireguard/server.pub

  echo
  echo "Server public key (share this with clients):"
  cat /etc/wireguard/server.pub
  echo

  local CLIENT_PUB=""
  prompt CLIENT_PUB "Paste CLIENT_PUBLIC_KEY (one line)"
  if ! echo "$CLIENT_PUB" | grep -Eq '^[A-Za-z0-9+/]{43}=$'; then
    echo "ERROR: client public key format doesn't look like WireGuard base64." >&2
    exit 2
  fi

  # Optional VPN-only app port lock-down
  local ENABLE_LOCKDOWN="no"
  local TCP_PORTS_CSV="443,43001,43011,43051,43061,43091"
  local UDP_RANGE="45000-45100"

  if confirm "Enable VPN-only lock-down for specific host ports (Docker DOCKER-USER via PostUp/PostDown)?"; then
    ENABLE_LOCKDOWN="yes"
    prompt TCP_PORTS_CSV "TCP ports to allow from VPN (comma-separated)" "$TCP_PORTS_CSV"
    prompt UDP_RANGE "UDP port range to allow from VPN (min-max)" "$UDP_RANGE"
  fi

  local WG_CONF="/etc/wireguard/${WG_IF}.conf"
  echo
  if [[ -f "$WG_CONF" ]]; then
    echo "Existing config found: $WG_CONF"
    if ! confirm "Overwrite $WG_CONF ?"; then
      echo "Aborting (no changes made to $WG_CONF)."
      exit 0
    fi
  fi

  local SERVER_PRIV
  SERVER_PRIV="$(cat /etc/wireguard/server.key)"

  echo "Writing $WG_CONF ..."

  # Build PostUp/PostDown lines if lock-down enabled
  local POST_RULES=""
  if [[ "$ENABLE_LOCKDOWN" == "yes" ]]; then
    local UDP_MIN UDP_MAX
    UDP_MIN="${UDP_RANGE%-*}"
    UDP_MAX="${UDP_RANGE#*-}"
    if [[ -z "$UDP_MIN" || -z "$UDP_MAX" || "$UDP_MIN" == "$UDP_MAX" && "$UDP_RANGE" == "$UDP_MIN" ]]; then
      echo "ERROR: UDP range must be formatted like 45000-45100" >&2
      exit 2
    fi

    # Normalize TCP ports list
    IFS=',' read -r -a TCP_PORTS <<< "${TCP_PORTS_CSV// /}"

    # NOTE: We restrict ACCEPT rules to traffic arriving on the WG interface to prevent spoofing from other NICs.
    POST_RULES+=$'\n'
    POST_RULES+="PostUp   = bash -lc 'iptables -nL DOCKER-USER >/dev/null 2>&1 || iptables -N DOCKER-USER || true'\n"
    POST_RULES+="PostUp   = bash -lc 'iptables -C DOCKER-USER -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT 2>/dev/null || iptables -I DOCKER-USER 1 -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT'\n"
    POST_RULES+="PostDown = bash -lc 'iptables -D DOCKER-USER -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT 2>/dev/null || true'\n"

    for p in "${TCP_PORTS[@]}"; do
      [[ -z "$p" ]] && continue
      POST_RULES+="PostUp   = bash -lc 'iptables -C DOCKER-USER -i ${WG_IF} -s ${WG_NET} -p tcp --dport ${p} -j ACCEPT 2>/dev/null || iptables -I DOCKER-USER 2 -i ${WG_IF} -s ${WG_NET} -p tcp --dport ${p} -j ACCEPT'\n"
      POST_RULES+="PostDown = bash -lc 'iptables -D DOCKER-USER -i ${WG_IF} -s ${WG_NET} -p tcp --dport ${p} -j ACCEPT 2>/dev/null || true'\n"
    done

    POST_RULES+="PostUp   = bash -lc 'iptables -C DOCKER-USER -i ${WG_IF} -s ${WG_NET} -p udp --dport ${UDP_MIN}:${UDP_MAX} -j ACCEPT 2>/dev/null || iptables -I DOCKER-USER 2 -i ${WG_IF} -s ${WG_NET} -p udp --dport ${UDP_MIN}:${UDP_MAX} -j ACCEPT'\n"
    POST_RULES+="PostDown = bash -lc 'iptables -D DOCKER-USER -i ${WG_IF} -s ${WG_NET} -p udp --dport ${UDP_MIN}:${UDP_MAX} -j ACCEPT 2>/dev/null || true'\n"

    for p in "${TCP_PORTS[@]}"; do
      [[ -z "$p" ]] && continue
      POST_RULES+="PostUp   = bash -lc 'iptables -C DOCKER-USER -p tcp --dport ${p} -j DROP 2>/dev/null || iptables -A DOCKER-USER -p tcp --dport ${p} -j DROP'\n"
      POST_RULES+="PostDown = bash -lc 'iptables -D DOCKER-USER -p tcp --dport ${p} -j DROP 2>/dev/null || true'\n"
    done
    POST_RULES+="PostUp   = bash -lc 'iptables -C DOCKER-USER -p udp --dport ${UDP_MIN}:${UDP_MAX} -j DROP 2>/dev/null || iptables -A DOCKER-USER -p udp --dport ${UDP_MIN}:${UDP_MAX} -j DROP'\n"
    POST_RULES+="PostDown = bash -lc 'iptables -D DOCKER-USER -p udp --dport ${UDP_MIN}:${UDP_MAX} -j DROP 2>/dev/null || true'\n"
  fi

  cat > "$WG_CONF" <<EOF
[Interface]
Address = ${WG_SERVER_ADDR}
ListenPort = ${WG_PORT}
PrivateKey = ${SERVER_PRIV}
EOF

  # Append optional PostUp/PostDown rules
  if [[ -n "$POST_RULES" ]]; then
    # shellcheck disable=SC2059
    printf "%b" "$POST_RULES" >> "$WG_CONF"
  fi

  cat >> "$WG_CONF" <<EOF

[Peer]
PublicKey = ${CLIENT_PUB}
AllowedIPs = ${CLIENT_ADDR}
EOF

  chmod 600 "$WG_CONF"

  echo
  echo "Enabling + starting WireGuard: wg-quick@${WG_IF}"
  systemctl enable --now "wg-quick@${WG_IF}"

  echo
  echo "wg show:"
  wg show
  echo
  echo "Done."
  echo
  echo "Next: run tools/wireguard/client_setup_macos.sh on your Mac."
}

main "$@"


