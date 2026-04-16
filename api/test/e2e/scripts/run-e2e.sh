#!/bin/sh
# Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
# Created by: Christian Larcomb
# This file is part of PubSub and is licensed under the GNU AGPLv3.
# See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

# ====================
# GLOBAL VARIABLES
# ====================

# Global variables (modified by functions below)
E2E_HOST="${E2E_HOST:-}"           # Detected by setup_e2e_host()
HOST_IP_FOR_CLIENT=""              # Set by detect_host_ip()
SHOW_HTML_REPORT=false             # Set by parse_flags()
TEST_MODE=""                       # Set by parse_flags() - --test-mode flag value
ENV_OUTPUT_NAME=".e2e.env"         # Set by parse_flags() - -o/--output output env filename (prevents clobbering local .env)
TEST_EXIT_CODE=0                   # Set by run_playwright_tests()
TEST_RESULTS_JSON=""               # Set by run_playwright_tests() - contains results.json content
COMPOSE_PROJECT_NAME=""            # Set by main() - unique project name for isolation: pubsub-e2e_test-<id>

# ====================
# UTILITY FUNCTIONS
# ====================

# Detect if we're running inside a Docker container
in_container() {
  [ -f /.dockerenv ] && return 0
  [ -r /proc/1/cgroup ] && grep -qiE 'docker|containerd|kubepods' /proc/1/cgroup && return 0
  return 1
}

# Try to resolve a hostname
can_resolve() {
  getent hosts "$1" >/dev/null 2>&1
}

# Detect Docker Desktop host access (Mac/Windows)
detect_docker_desktop_host() {
  if can_resolve "host.docker.internal"; then
    echo "host.docker.internal"
  elif can_resolve "docker.for.mac.host.internal"; then
    echo "docker.for.mac.host.internal"
  fi
}

# Detect Linux container gateway IP
detect_gateway_ip() {
  # Try modern ip command first
  if command -v ip >/dev/null 2>&1; then
    ip route 2>/dev/null | awk '/default/ {print $3; exit}'
    return
  fi

  # Try legacy route command
  if command -v route >/dev/null 2>&1; then
    route -n 2>/dev/null | awk '$1 == "0.0.0.0" {print $2; exit}'
    return
  fi

  # Parse /proc/net/route directly (hex little-endian)
  if [ -r /proc/net/route ]; then
    gw_hex=$(awk '$2 == "00000000" && $3 != "00000000" {print $3; exit}' /proc/net/route)
    if [ -n "${gw_hex:-}" ]; then
      # Convert hex LE (e.g. 010011AC) => 172.17.0.1
      set -- $(echo "$gw_hex" | sed 's/\(..\)\(..\)\(..\)\(..\)/\4 \3 \2 \1/')
      printf "%d.%d.%d.%d" "$((16#$1))" "$((16#$2))" "$((16#$3))" "$((16#$4))"
    fi
  fi
}

# ====================
# INITIALIZATION FUNCTIONS
# ====================

# Setup directory paths
setup_directories() {
  # POSIX-compatible script directory detection
  SCRIPT_DIR=$( cd -- "$( dirname -- "$0" )" && pwd )
  E2E_DIR="$SCRIPT_DIR/.."
  # ROOT_DIR should be 4 levels up from scripts/run-e2e.sh
  # api/test/e2e/scripts/run-e2e.sh -> api/test/e2e/scripts -> api/test/e2e -> api/test -> api -> root
  ROOT_DIR="$SCRIPT_DIR/../../../../"
}

# Detect E2E_HOST for reaching published service ports
setup_e2e_host() {
  if [ -n "${E2E_HOST:-}" ]; then
    echo "E2E host for healthchecks (provided): ${E2E_HOST}"
    return 0
  fi

  echo "Debug: Detecting E2E_HOST..."
  echo "Debug: in_container=$(in_container && echo 'true' || echo 'false')"

  # For container environments, prioritize gateway detection
  if in_container; then
    echo "Debug: Running in container, trying gateway detection..."
    E2E_HOST=$(detect_gateway_ip)
    if [ -n "$E2E_HOST" ]; then
      echo "E2E host for healthchecks (gateway): ${E2E_HOST}"
    else
      echo "Debug: Gateway detection failed, trying Docker Desktop host access..."
      # Fallback to Docker Desktop host access
      E2E_HOST=$(detect_docker_desktop_host)
      if [ -n "$E2E_HOST" ]; then
        echo "E2E host for healthchecks (Docker Desktop): ${E2E_HOST}"
      else
        # Final fallback
        E2E_HOST="localhost"
        echo "E2E host for healthchecks (localhost fallback): ${E2E_HOST}"
      fi
    fi
  else
    # Local development - try Docker Desktop first, then localhost
    echo "Debug: Running locally, trying Docker Desktop host access..."
    E2E_HOST=$(detect_docker_desktop_host)
    if [ -n "$E2E_HOST" ]; then
      echo "E2E host for healthchecks (Docker Desktop): ${E2E_HOST}"
    else
      E2E_HOST="localhost"
      echo "E2E host for healthchecks (localhost): ${E2E_HOST}"
      echo "  Note: If services are running in Docker, localhost may not work from outside containers"
    fi
  fi
}

# Verify Docker is available
verify_docker() {
  if ! command -v docker >/dev/null 2>&1; then
    echo "Error: docker CLI not found in PATH"
    exit 1
  fi
  if ! docker info >/dev/null 2>&1; then
    echo "Error: Docker daemon not reachable."
    echo "  DOCKER_HOST=${DOCKER_HOST:-<unset>}"
    exit 1
  fi
}

# Parse command line flags
parse_flags() {
  while [ $# -gt 0 ]; do
    case "$1" in
      --html-report)
        SHOW_HTML_REPORT=true
        shift
        ;;
      --test-mode=*)
        TEST_MODE="${1#*=}"
        # Validate test mode value
        case "$TEST_MODE" in
          mixed|success|fail)
            ;;
          *)
            echo "Error: Invalid --test-mode value: $TEST_MODE"
            echo "  Valid values: mixed, success, fail"
            exit 1
            ;;
        esac
        shift
        ;;
      -o|--output)
        if [ -z "${2:-}" ]; then
          echo "Error: $1 requires a value (e.g. -o .e2e.env)"
          exit 1
        fi
        ENV_OUTPUT_NAME="$2"
        shift 2
        ;;
      -o=*|--output=*)
        ENV_OUTPUT_NAME="${1#*=}"
        shift
        ;;
      *)
        shift
        ;;
    esac
  done
}

# Setup color codes
setup_colors() {
  GREEN='\033[0;32m'
  RED='\033[0;31m'
  NC='\033[0m'
}

# ====================
# CLIENT CONFIGURATION FUNCTIONS
# ====================

# Detect host IP for client API env (used by browser hitting Docker-exposed ports)
detect_host_ip() {
  # Prefer PW_BASE_URL host when provided (keeps behaviour override-able)
  if [ -n "${PW_BASE_URL:-}" ]; then
    local base="${PW_BASE_URL#*://}"
    local host="${base%%[:/]*}"
    if [ -n "$host" ]; then
      echo "$host"
      return 0
    fi
  fi

  # Use the same E2E_HOST that health checks use (already detected above)
  if [ -n "${E2E_HOST:-}" ] && [ "${E2E_HOST}" != "localhost" ]; then
    echo "${E2E_HOST}"
    return 0
  fi

  # macOS: try common Wi-Fi interfaces
  if command -v ipconfig >/dev/null 2>&1; then
    for iface in en0 en1; do
      local ip
      ip=$(ipconfig getifaddr "$iface" 2>/dev/null || true)
      if [ -n "$ip" ]; then
        echo "$ip"
        return 0
      fi
    done
  fi

  # Linux / generic: first non-empty hostname -I address
  if command -v hostname >/dev/null 2>&1; then
    local ip
    ip=$(hostname -I 2>/dev/null | awk '{print $1}')
    if [ -n "$ip" ]; then
      echo "$ip"
      return 0
    fi
  fi

  # Fallback
  echo "localhost"
}

# Setup client env configuration for Docker networking
setup_client_config() {
  echo -e "${GREEN}Starting E2E Test Runner (Playwright Mode)...${NC}"

  # Ensure env files exist for all nodes based on .template.env defaults
  echo "Generating ${ENV_OUTPUT_NAME} files from .template.env..."
  cd "$ROOT_DIR"
  ./cicd/utilities/multi.gen_envs.sh -o "$ENV_OUTPUT_NAME"

  # Update client env file with Docker-specific networking values for E2E testing
  # Client runs on port 80, connects to services via HTTPS/WSS through proxy using Docker DNS
  echo "Configuring client ${ENV_OUTPUT_NAME} for Docker networking (using Docker DNS service names)..."
  CLIENT_ENV="$ROOT_DIR/client/${ENV_OUTPUT_NAME}"
  if [ -f "$CLIENT_ENV" ]; then
    # Use Docker DNS service name 'proxy' instead of IP addresses
    # Client and proxy are on the same 'client' network, so Docker DNS resolves 'proxy'
    # Use HTTPS/WSS protocols since client connects through reverse proxy
    # Use +1 ports (43001, 43011, etc.) since services are accessed through proxy
    # Note: Client runs on port 80 inside Docker, proxy exposes port 443 for HTTPS access
    case "$OSTYPE" in
      darwin*)
        # macOS uses BSD sed, requires backup extension
      sed -i '' \
        -e 's|^REACT_APP_API_PROTO=.*|REACT_APP_API_PROTO=https|' \
        -e 's|^REACT_APP_SOCKET_PROTO=.*|REACT_APP_SOCKET_PROTO=wss|' \
        -e 's|^REACT_APP_PUBLIC_HOST=.*|REACT_APP_PUBLIC_HOST=|' \
        -e "s|^REACT_APP_PRIVATE_HOST=.*|REACT_APP_PRIVATE_HOST=${HOST_IP_FOR_CLIENT}|" \
        -e 's|^REACT_APP_API_CORE_PORT=.*|REACT_APP_API_CORE_PORT=43001|' \
        -e 's|^REACT_APP_API_STREAM_PORT=.*|REACT_APP_API_STREAM_PORT=43011|' \
        -e 's|^REACT_APP_API_SESSION_PORT=.*|REACT_APP_API_SESSION_PORT=43051|' \
        -e 's|^REACT_APP_API_CHAT_PORT=.*|REACT_APP_API_CHAT_PORT=43061|' \
        -e 's|^REACT_APP_API_CDN_PORT=.*|REACT_APP_API_CDN_PORT=43091|' \
        -e 's|^REACT_APP_CLIENT_MODE=.*|REACT_APP_CLIENT_MODE=LIVE|' \
        -e 's|^REACT_APP_DATA_MODE=.*|REACT_APP_DATA_MODE=LIVE|' \
        -e 's|^REACT_APP_PLAYWRIGHT_MODE=.*|REACT_APP_PLAYWRIGHT_MODE=true|' \
        "$CLIENT_ENV"
        ;;
      *)
        # Linux uses GNU sed
        sed -i \
        -e 's|^REACT_APP_API_PROTO=.*|REACT_APP_API_PROTO=https|' \
        -e 's|^REACT_APP_SOCKET_PROTO=.*|REACT_APP_SOCKET_PROTO=wss|' \
        -e 's|^REACT_APP_PUBLIC_HOST=.*|REACT_APP_PUBLIC_HOST=|' \
        -e "s|^REACT_APP_PRIVATE_HOST=.*|REACT_APP_PRIVATE_HOST=${HOST_IP_FOR_CLIENT}|" \
        -e 's|^REACT_APP_API_CORE_PORT=.*|REACT_APP_API_CORE_PORT=43001|' \
        -e 's|^REACT_APP_API_STREAM_PORT=.*|REACT_APP_API_STREAM_PORT=43011|' \
        -e 's|^REACT_APP_API_SESSION_PORT=.*|REACT_APP_API_SESSION_PORT=43051|' \
        -e 's|^REACT_APP_API_CHAT_PORT=.*|REACT_APP_API_CHAT_PORT=43061|' \
        -e 's|^REACT_APP_API_CDN_PORT=.*|REACT_APP_API_CDN_PORT=43091|' \
        -e 's|^REACT_APP_CLIENT_MODE=.*|REACT_APP_CLIENT_MODE=LIVE|' \
        -e 's|^REACT_APP_DATA_MODE=.*|REACT_APP_DATA_MODE=LIVE|' \
        -e 's|^REACT_APP_PLAYWRIGHT_MODE=.*|REACT_APP_PLAYWRIGHT_MODE=true|' \
        "$CLIENT_ENV"
        ;;
    esac
    echo "✓ Client ${ENV_OUTPUT_NAME} configured for Docker networking (host: ${HOST_IP_FOR_CLIENT})"
  else
    echo "⚠ Warning: Client ${ENV_OUTPUT_NAME} file not found at $CLIENT_ENV"
  fi
}

# Ensure MDB security keyfile exists
setup_mdb_security() {
  echo "Ensuring MDB security keyfile exists..."
  if [ ! -f "$ROOT_DIR/api/mdb/auth/security.keyfile" ]; then
    echo "Generating MDB security keyfile..."
    cd "$ROOT_DIR/api/mdb"
    sh ./auth/gen_sec_keyfile.sh
    cd "$ROOT_DIR"
  else
    echo "MDB security keyfile already exists"
  fi
}

# Generate development certificates
setup_certificates() {
  echo "Ensuring development certificates exist..."
  CA_FACTORY_DIR="$ROOT_DIR/tools/certificate_authority_factory"
  CA_BUILD_SH="$CA_FACTORY_DIR/build.sh"
  CA_COPY_SH="$CA_FACTORY_DIR/copy.sh"
  if [ -x "$CA_BUILD_SH" ] || [ -f "$CA_BUILD_SH" ]; then
    if ! command -v openssl >/dev/null 2>&1; then
      echo "Error: openssl not found; cannot generate development certificates"
      exit 1
    fi

    if ! command -v curl >/dev/null 2>&1; then
      echo "Error: curl not found; cannot perform health checks"
      exit 1
    fi

    # Provide an IP for SAN when possible (reuses what we already detected for client)
    # The cert factory script falls back to localhost if unset.
    CA_IP_SAN="$HOST_IP_FOR_CLIENT"
    export CA_IP_SAN

    echo "Generating CA/certs via certificate_authority_factory..."
    sh "$CA_BUILD_SH" || {
      echo "Error: certificate authority build failed"
      exit 1
    }
    echo "Copying certs into node directories..."
    sh "$CA_COPY_SH" || {
      echo "Error: certificate copy failed"
      exit 1
    }
  else
    echo "Warning: certificate_authority_factory not found at $CA_FACTORY_DIR; continuing without cert generation"
  fi
}

# ====================
# BUILD PREPARATION FUNCTIONS
# ====================

# Client bundle will be built by docker-compose using Dockerfile.pw
# Dockerfile.pw sets REACT_APP_PLAYWRIGHT_MODE=true during build
log_client_bundle_info() {
  echo "Client bundle will be built by docker-compose (Dockerfile.pw sets REACT_APP_PLAYWRIGHT_MODE=true)"
}




# ====================
# SERVICE MANAGEMENT FUNCTIONS
# ====================

# Launch Docker services with Playwright configuration
start_services() {
  echo "Ensuring Docker services are up (using docker-compose.pw.yml)..."
  cd "$ROOT_DIR"

  # Build and start services (output shown in real-time)
  echo "Building and starting services..."
  if ! docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.pw.yml up -d --build; then
    BUILD_EXIT=$?
    echo -e "${RED}Error: Docker compose build/start failed with exit code $BUILD_EXIT${NC}"
    echo ""
    echo "Checking which services failed to start..."
    docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.pw.yml ps
    echo ""
    echo "Checking build logs for errors..."
    docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.pw.yml logs --tail 100 2>&1 | grep -iE "error|failed|fatal" | head -30 || true
    echo ""
    echo "Checking individual service build status..."
    # Check each service individually to see which one failed
    docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.pw.yml ps --format json 2>/dev/null | grep -v "Up" || true
    exit 1
  fi
}

# Verify critical services are actually running
verify_critical_services() {
  echo "Verifying critical services started successfully..."
  CRITICAL_SERVICES="client core mdb"
  ALL_RUNNING=true
  FAILED_SERVICES=""

  for service in $CRITICAL_SERVICES; do
    # Check if service is running (grep for "Up" in docker compose ps output)
    if ! docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.pw.yml ps "$service" 2>/dev/null | grep -q "Up"; then
      echo -e "${RED}Error: Service '$service' failed to start${NC}"
      echo "Service status:"
      docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.pw.yml ps "$service" 2>&1 || true
      echo ""
      echo "Build/start logs for '$service':"
      docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.pw.yml logs "$service" --tail 50 2>&1 || true
      echo ""
      ALL_RUNNING=false
      FAILED_SERVICES="$FAILED_SERVICES $service"
    fi
  done

  if [ "$ALL_RUNNING" != "true" ]; then
    echo -e "${RED}Error: One or more critical services failed to start:${NC}"
    echo "  Failed services:$FAILED_SERVICES"
    echo ""
    echo "Full service status:"
    docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.pw.yml ps
    exit 1
  fi

}

# ====================
# HEALTH CHECKING FUNCTIONS
# ====================

# Setup environment variables for health checks
setup_health_check_env() {
  # Export E2E_HOST (already set by setup_e2e_host())
  export E2E_HOST
  # Set default values for environment variables (script is responsible for defaults)
  # These are passed to docker-compose and the playwright container
  export PW_BASE_URL="${PW_BASE_URL:-https://${E2E_HOST}}"
  
  # Set E2E_TEST_MODE from --test-mode flag, environment variable, or default to 'mixed'
  if [ -n "$TEST_MODE" ]; then
    # Map flag values to expected values: success -> all_success, fail -> all_fail, mixed -> mixed
    case "$TEST_MODE" in
      success)
        export E2E_TEST_MODE="all_success"
        ;;
      fail)
        export E2E_TEST_MODE="all_fail"
        ;;
      mixed)
        export E2E_TEST_MODE="mixed"
        ;;
    esac
  else
    # Use environment variable if set, otherwise default to 'mixed'
    export E2E_TEST_MODE="${E2E_TEST_MODE:-mixed}"
  fi

  # Set Playwright base URL for this run
  # Playwright container uses Docker DNS to access services (proxy -> client)
  echo "Using Playwright base URL: $PW_BASE_URL"
  echo "  (Playwright tests run in container and use Docker DNS to access services)"

  # Note: API_MS_SECURE_KEY is loaded by containers from their env files via dotenv
  # For E2E tests, the value is guaranteed to be "REPLACE" (see api/test/e2e/helpers/api-utils.js)
  # Set it for healthcheck script to use
  export API_MS_SECURE_KEY="REPLACE"
}

# Helper function to check service health
check_health() {
  url=$1
  name=$2
  max_retries=$3
  use_secure_key=${4:-false}
  container_name=${5:-}
  count=0

  echo "Checking $name..."
  echo "  URL: $url"
  if [ -n "$container_name" ]; then
    echo "  (Executing check from inside container: $container_name)"
  fi
  if [ "$use_secure_key" = "true" ]; then
    echo "  Using ms-secure-key header"
  fi
  echo -n "  Status: "

  # Build curl command with optional ms-secure-key header.
  # Prefer running curl inside the service container (avoids host/DinD DNS issues).
  if [ "$use_secure_key" = "true" ] && [ -n "$API_MS_SECURE_KEY" ]; then
    base_cmd="curl -sk -H \"ms-secure-key: $API_MS_SECURE_KEY\" -w \"%{http_code}\" -o /dev/null \"$url\""
  else
    base_cmd="curl -sk -w \"%{http_code}\" -o /dev/null \"$url\""
  fi
  if [ -n "$container_name" ]; then
    curl_cmd="docker exec \"$container_name\" sh -lc '$base_cmd'"
  else
    curl_cmd="$base_cmd"
  fi

  while [ $count -lt $max_retries ]; do
    response=$(eval $curl_cmd)
    http_code=$?

    # Check if curl succeeded and got HTTP response
    if [ $http_code -eq 0 ] && [ -n "$response" ]; then
      if [ "$response" = "200" ]; then
        echo -e "${GREEN}✓ Ready (HTTP 200)${NC}"
      return 0
      else
        # Show HTTP code every 5 attempts or on first attempt
        if [ $count -eq 0 ] || [ $((count % 5)) -eq 0 ]; then
          echo -n "[HTTP $response] "
        fi
      fi
    else
      # Connection failed - show every 5 attempts
      if [ $count -eq 0 ] || [ $((count % 5)) -eq 0 ]; then
        echo -n "[Connecting...] "
      fi
    fi

    # Show progress every 10 attempts
    if [ $((count % 10)) -eq 0 ] && [ $count -gt 0 ]; then
      elapsed=$((count * 3))
      remaining=$(((max_retries - count) * 3))
      echo ""
      echo "  Still waiting... (${elapsed}s elapsed, ~${remaining}s remaining)"
      echo -n "  Status: "
    fi

    sleep 3
    count=$((count+1))
  done

  echo ""
  echo -e "  ${RED}✗ FAILED (timeout after $((max_retries * 3)) seconds)${NC}"
  return 1
}

wait_for_core_hydration() {
  local max_retries=200
  local count=0

  echo ""
  echo "=== Waiting for Core system hydration (Users + AppInviteCodeSets) ==="

  while [ $count -lt $max_retries ]; do
    # Use POST so we can parse payload.status from the JSON body
    local response http_code curl_exit
    response=$(curl -sk -X GET \
      -H "Content-Type: application/json" \
      -H "ms-secure-key: $API_MS_SECURE_KEY" \
      -w "%{http_code}" \
      -o /tmp/core_hydration_$$.json \
      "http://${E2E_HOST}:43000/api/v1/core/healthcheck/all" \
      -d '{}' 2>/dev/null)
    curl_exit=$?
    http_code=$response

    if [ $curl_exit -eq 0 ] && [ -n "$http_code" ]; then
      if [ "$http_code" = "200" ]; then
        # Parse payload.status from JSON using POSIX-compliant tools
        # Note: There are TWO status fields:
        #   - header.status: API response status (always "Success")
        #   - payload.status: Readiness indicator ("READY", "DEGRADED", etc.) - THIS IS WHAT WE WANT
        local core_status
        if [ -f /tmp/core_hydration_$$.json ]; then
          # Extract payload.status (not header.status).
          # Core returns a compact single-line JSON; this targets the status inside the payload object:
          #   ..."payload":{...,"status":"READY",...}...
          core_status=$(tr -d '\r\n' < /tmp/core_hydration_$$.json 2>/dev/null | \
            sed -n 's/.*"payload":[[:space:]]*{[^}]*"status"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -1)
          # Default to UNKNOWN if not found
          core_status="${core_status:-UNKNOWN}"
        else
          core_status="UNKNOWN"
        fi

        if [ "$core_status" = "READY" ]; then
          echo -e "${GREEN}✓ Core reports READY (nodes healthy, invite codes loaded)${NC}"
          rm -f /tmp/core_hydration_$$.json 2>/dev/null
          return 0
        else
          # DEGRADED or UNKNOWN – show occasional progress
          if [ $count -eq 0 ] || [ $((count % 10)) -eq 0 ]; then
            echo "  Core healthcheck/all reports status='$core_status' (waiting for READY)..."
            if [ -f /tmp/core_hydration_$$.json ]; then
              head -5 /tmp/core_hydration_$$.json | sed 's/^/    /'
            fi
          fi
        fi
      else
        echo ""
        echo -e "  ${RED}✗ Core healthcheck/all returned unexpected HTTP ${http_code} (expected 200).${NC}"
        if [ -f /tmp/core_hydration_$$.json ]; then
          echo "  Response:"
          head -5 /tmp/core_hydration_$$.json | sed 's/^/    /'
        fi
        rm -f /tmp/core_hydration_$$.json 2>/dev/null
        return 1
      fi
    else
      if [ $count -eq 0 ] || [ $((count % 5)) -eq 0 ]; then
        echo -n "  [Connecting to Core healthcheck/all...] "
      fi
    fi

    sleep 3
    count=$((count+1))
  done

  echo ""
  echo -e "  ${RED}✗ FAILED waiting for Core hydration (timeout after $((max_retries * 3)) seconds)${NC}"
  if [ -f /tmp/core_hydration_$$.json ]; then
    echo "  Last response:"
    head -5 /tmp/core_hydration_$$.json | sed 's/^/    /'
    rm -f /tmp/core_hydration_$$.json 2>/dev/null
  fi
  return 1
}

# Function to wait for all services to be ready
wait_for_all_services() {
  echo "Waiting for services to be ready..."
  echo "Note: MongoDB takes time to initialize (starts insecure, runs init scripts, restarts with auth)"

  # Wait for MongoDB to be fully initialized (this takes the longest - up to 10 minutes)
  # MDB goes through: start without auth -> init scripts -> shutdown -> restart with auth
  # We wait for MDB to be listening and ready before checking MDBIN
  echo "Waiting for MongoDB to be fully initialized (this may take 2-10 minutes)..."
  echo "MDB initialization sequence:"
  echo "  1. Start without auth"
  echo "  2. Run initialization scripts (collections, users, default documents)"
  echo "  3. Shutdown"
  echo "  4. Restart with auth enabled"
  echo ""

  # First, wait for MDB to be listening on port 43080
  # We check both: 1) mongod process is running, 2) mongosh can connect to port 43080
  # This works for both NO_AUTH and WITH_AUTH phases
  echo "Waiting for MDB to start listening on port 43080..."
  MDB_READY=false
  i=1
  while [ $i -le 200 ]; do
    # In DinD, it's possible for compose to still be building/creating containers.
    # Distinguish "container missing / not running" from "mongod not started".
    if ! docker ps -a --format "{{.Names}}" | grep -q "^pubsub-mdb-pw$"; then
      if [ $((i % 20)) -eq 0 ]; then
        echo "  MDB container not created yet (attempt $i/200)..."
        docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.pw.yml ps mdb || true
        docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.pw.yml logs mdb --tail 50 || true
      fi
      sleep 3
      continue
    fi

    if ! docker ps --format "{{.Names}}" | grep -q "^pubsub-mdb-pw$"; then
      if [ $((i % 20)) -eq 0 ]; then
        echo "  MDB container exists but is not running yet (attempt $i/200)..."
        docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.pw.yml ps mdb || true
        docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.pw.yml logs mdb --tail 50 || true
      fi
      sleep 3
      continue
    fi

    # Check if mongod process is running inside container
    if docker exec pubsub-mdb-pw pgrep -f "mongod" > /dev/null 2>&1; then
      # Check if port 43080 is reachable by attempting a mongosh command.
      # In WITH_AUTH mode, ping may be unauthorized; that still proves the daemon is listening.
      MDB_PING_OUT=$(docker exec pubsub-mdb-pw sh -lc 'mongosh --quiet --port 43080 --eval "db.adminCommand({ ping: 1 })"' 2>&1)
      MDB_PING_RC=$?
      if [ "$MDB_PING_RC" -eq 0 ] || echo "$MDB_PING_OUT" | grep -qiE "Unauthorized|not authorized|Authentication|requires authentication"; then
        echo "✓ MDB is listening on port 43080"
        MDB_READY=true
        break
      fi
    fi
    if [ $((i % 20)) -eq 0 ]; then
      echo "  Still waiting for MDB... (attempt $i/200, ~$((i*3)) seconds)"
      # Check if mongod process exists
      if docker exec pubsub-mdb-pw pgrep -f "mongod" > /dev/null 2>&1; then
        echo "  → mongod process is running, waiting for port to be ready..."
      else
        echo "  → mongod process not yet started..."
      fi
      docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.pw.yml logs mdb --tail 5 2>&1 | grep -E "Launching|initialized|mongod.*started|listening|shutdown|auth" | tail -2
    fi
    sleep 3
    i=$((i + 1))
  done

  if [ "$MDB_READY" != "true" ]; then
    echo -e "${RED}MDB failed to start listening within 10 minutes${NC}"
    echo "Checking mongod process status..."
    docker exec pubsub-mdb-pw pgrep -f "mongod" > /dev/null 2>&1 && echo "  → mongod process IS running" || echo "  → mongod process NOT running"
    echo "Checking port 43080..."
    MDB_PING_OUT=$(docker exec pubsub-mdb-pw sh -lc 'mongosh --quiet --port 43080 --eval "db.adminCommand({ ping: 1 })"' 2>&1)
    MDB_PING_RC=$?
    if [ "$MDB_PING_RC" -eq 0 ] || echo "$MDB_PING_OUT" | grep -qiE "Unauthorized|not authorized|Authentication|requires authentication"; then
      echo "  → mongosh was able to connect to port 43080 (daemon is listening)"
    else
      echo "  → mongosh could NOT connect to port 43080"
      echo "  → mongosh output (last attempt):"
      echo "$MDB_PING_OUT" | tail -5 | sed 's/^/    /'
    fi
    echo "MDB logs:"
    docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.pw.yml logs mdb --tail 50
    return 1
  fi

  # Now wait for MDBIN to connect (MDBIN has its own retry logic, but we wait here too)
  # MDBIN is an internal node - requires ms-secure-key header
  echo ""
  echo "=== Waiting for MDBIN to connect to MDB ==="
  echo "MDBIN will retry connections automatically (up to 60 attempts with 3-minute timeout)..."
  check_health "http://${E2E_HOST}:43020/api/v1/mdbin/healthcheck" "MDBIN (MongoDB Interface)" 200 true || {
    echo -e "${RED}MDBIN failed to connect to MDB within timeout${NC}"
    echo "Checking MDB logs..."
    docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.pw.yml logs mdb --tail 30
    echo "Checking MDBIN logs..."
    docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.pw.yml logs mdbin --tail 30
    return 1
  }

  # Wait for other critical services
  # Internal nodes require ms-secure-key header
  echo ""
  echo "=== Waiting for other critical services ==="
  check_health "http://${E2E_HOST}:43030/api/v1/crypto/healthcheck" "Crypto Node" 30 true || return 1
  check_health "http://${E2E_HOST}:43050/api/v1/session/healthcheck/" "Session Node" 30 true || return 1
  check_health "http://${E2E_HOST}:43040/api/v1/cdnin/healthcheck/" "CDNIN Node" 30 true || return 1

  # Check Core API (depends on MDBIN, Crypto, Session, CDNIN)
  # Note: Core's /healthcheck/all checks ALL nodes including stream/chat/payin
  # If stream is not running, it will return 500. For E2E tests, we just need Core to be responsive.
  echo ""
  echo "=== Performing overall health check for system via Core API ==="
  # Try the aggregate healthcheck first, but don't fail if it returns 500 (stream might be down)
  check_health "http://${E2E_HOST}:43000/api/v1/core/healthcheck/all" "Core Node (aggregate)" 30 false || return 1

  # Check Client (React) using configured base URL
  echo ""
  echo "=== Checking Client UI ==="
  check_health "$PW_BASE_URL" "Client UI" 20 || echo -e "${RED}Warning: Client UI not reachable at $PW_BASE_URL. Tests might fail.${NC}"

  echo ""
  echo -e "${GREEN}All services are ready!${NC}"
  wait_for_core_hydration || return 1
}

# ====================
# TEST EXECUTION FUNCTIONS
# ====================

# Run Playwright tests in container (starts playwright service with --profile test)
run_playwright_tests() {
  echo -e "${GREEN}Running Playwright Tests in container...${NC}"

  echo "Test Mode: $E2E_TEST_MODE"
  echo "  - all_success: Only success cases (for devs pre-PR)"
  echo "  - all_fail: Only failure/security cases"
  echo "  - mixed: All tests (for CI pipeline)"

  # Build base docker compose command with isolated project name
  local compose_cmd="docker compose -p $COMPOSE_PROJECT_NAME -f docker-compose.pw.yml --profile test run"
  local playwright_exit_code=0
  
  # Conditionally add volume mount and command override for HTML report
  if [ "$SHOW_HTML_REPORT" = "true" ]; then
    echo "HTML report will be served after tests complete..."
    echo "Note: Test output will be streamed in real-time from the container"
    echo ""
    # Run tests, then serve report (chain commands)
    # Capture output and exit code - output streams directly to terminal
    # Note: show-report is only called here when --html-report flag is used
    set +e  # Temporarily disable exit on error to capture exit code
    $compose_cmd --rm \
      -v "$ROOT_DIR/api/test/e2e/test-results:/app/test-results" \
      -e E2E_TEST_MODE="${E2E_TEST_MODE:-mixed}" \
      -e CI=true \
      -e PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 \
      playwright sh -c "npx playwright test && npx playwright show-report --host 0.0.0.0" 2>&1
    playwright_exit_code=$?
    set -e  # Re-enable exit on error
    
    echo ""
    echo "=== Playwright Test Execution Complete ==="
    echo "Exit code from docker compose: $playwright_exit_code"
    echo ""
    
    # Set exit code based on playwright exit code
    TEST_EXIT_CODE=$playwright_exit_code
    echo "Set TEST_EXIT_CODE to $TEST_EXIT_CODE (from playwright exit code)"
  else
    # Run without --rm so we can extract files after container exits
    # Use docker compose run which streams output in real-time
    # The output will be shown directly to stdout/stderr
    echo "Running Playwright tests..."
    echo "Note: Test output will be streamed in real-time from the container"
    echo ""
    
    # Run the container - output streams directly to terminal
    # We capture the exit code immediately after the command completes
    # Set CI=true to ensure Playwright runs in non-interactive mode
    set +e  # Temporarily disable exit on error to capture exit code
    $compose_cmd \
      -e E2E_TEST_MODE="${E2E_TEST_MODE:-mixed}" \
      -e CI=true \
      -e PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 \
      playwright 2>&1
    playwright_exit_code=$?
    set -e  # Re-enable exit on error
    
    echo ""
    echo "=== Playwright Test Execution Complete ==="
    echo "Exit code from docker compose: $playwright_exit_code"
    echo ""
    
    # Get container ID directly using the isolated project name
    # Use -a flag to include stopped containers since the container exits after tests
    local container_id=$(docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.pw.yml ps -a -q playwright 2>/dev/null | head -1)
    
    if [ -z "$container_id" ]; then
      echo -e "${RED}⚠ ERROR: Could not find playwright container${NC}"
      TEST_RESULTS_JSON=""
      # If we can't find the container, this is a critical failure
      if [ $playwright_exit_code -ne 0 ]; then
        TEST_EXIT_CODE=$playwright_exit_code
      else
        TEST_EXIT_CODE=1
      fi
      echo -e "${RED}Setting TEST_EXIT_CODE to $TEST_EXIT_CODE (container not found)${NC}"
    else
      echo "Found playwright container: $container_id"
      
      # Capture and display full container logs (includes any output that might have been buffered)
      echo ""
      echo "=== Full Playwright Container Logs ==="
      docker logs "$container_id" 2>&1 || true
      echo "=== End Playwright Container Logs ==="
      echo ""
      
      # Extract results.json content using docker cp (works on stopped containers)
      local results_source="/app/test-results/results.json"
      local temp_results=$(mktemp)
      
      echo "Extracting test results from container: $container_id"
      
      # Use docker cp to copy file from stopped container to temp file
      if docker cp "${container_id}:${results_source}" "$temp_results" 2>/dev/null; then
        TEST_RESULTS_JSON=$(cat "$temp_results" 2>/dev/null)
        rm -f "$temp_results"
        
        if [ -n "$TEST_RESULTS_JSON" ]; then
          echo "✓ Extracted results.json from container"
        else
          echo -e "${RED}⚠ ERROR: results.json file is empty${NC}"
          TEST_RESULTS_JSON=""
        fi
      else
        echo -e "${RED}⚠ ERROR: Could not extract results.json from container (file may be missing)${NC}"
        rm -f "$temp_results"
        TEST_RESULTS_JSON=""
      fi
      
      # Remove the container manually (since we didn't use --rm)
      docker rm -f "$container_id" 2>/dev/null || true
      
      # Set exit code based on playwright exit code
      # This is the primary source of truth for test success/failure
      TEST_EXIT_CODE=$playwright_exit_code
      echo "Set TEST_EXIT_CODE to $TEST_EXIT_CODE (from playwright exit code)"
    fi
  fi
  
  # Final validation: ensure TEST_EXIT_CODE reflects playwright exit code
  # This is critical - the exit code from playwright is the source of truth
  if [ $playwright_exit_code -ne 0 ]; then
    TEST_EXIT_CODE=$playwright_exit_code
    echo ""
    echo -e "${RED}═══════════════════════════════════════════════════════════${NC}"
    echo -e "${RED}  PLAYWRIGHT TESTS FAILED${NC}"
    echo -e "${RED}  Exit code: $playwright_exit_code${NC}"
    echo -e "${RED}  TEST_EXIT_CODE set to: $TEST_EXIT_CODE${NC}"
    echo -e "${RED}═══════════════════════════════════════════════════════════${NC}"
    echo ""
  else
    echo ""
    echo -e "${GREEN}═══════════════════════════════════════════════════════════${NC}"
    echo -e "${GREEN}  PLAYWRIGHT TESTS COMPLETED SUCCESSFULLY${NC}"
    echo -e "${GREEN}  Exit code: $playwright_exit_code${NC}"
    echo -e "${GREEN}  TEST_EXIT_CODE set to: $TEST_EXIT_CODE${NC}"
    echo -e "${GREEN}═══════════════════════════════════════════════════════════${NC}"
    echo ""
  fi
}

# POSIX-compliant JSON parser for test results
# Returns failed_count as exit code (0 if no failures, number of failures otherwise)
parse_test_results_posix() {
  local json_content="$1"
  if [ -z "$json_content" ]; then
    echo "Test results content is empty"
    return 1
  fi
  
  # Create temporary file for parsing (sed/grep need a file)
  local tmp_file=$(mktemp)
  echo "$json_content" > "$tmp_file"
  trap "rm -f '$tmp_file'" EXIT

  echo ""
  echo "=== Test Summary ==="

  # Count test statuses using grep
  local passed_count=$(grep -o '"status"[[:space:]]*:[[:space:]]*"passed"' "$tmp_file" 2>/dev/null | wc -l | tr -d '[:space:]')
  local failed_count=$(grep -o '"status"[[:space:]]*:[[:space:]]*"failed"' "$tmp_file" 2>/dev/null | wc -l | tr -d '[:space:]')
  local skipped_count=$(grep -o '"status"[[:space:]]*:[[:space:]]*"skipped"' "$tmp_file" 2>/dev/null | wc -l | tr -d '[:space:]')
  
  # Ensure counts are numeric (default to 0 if empty)
  passed_count=${passed_count:-0}
  failed_count=${failed_count:-0}
  skipped_count=${skipped_count:-0}

  # Calculate total
  local total=$((passed_count + failed_count + skipped_count))

  # Display summary
  echo "Total Tests: $total"
  echo "  ✓ Passed: $passed_count"
  echo "  ✗ Failed: $failed_count"
  if [ "$skipped_count" -gt 0 ]; then
    echo "  ⊘ Skipped: $skipped_count"
  fi
  echo ""

  # Extract and display failed tests with error messages
  if [ "$failed_count" -gt 0 ]; then
    echo "Failed Tests:"
    echo "─────────────────────────────────────────────────────────────"
    
    # Extract file names from context around failed status
    local failed_files=$(grep -B 30 '"status"[[:space:]]*:[[:space:]]*"failed"' "$tmp_file" 2>/dev/null | \
      grep -o '"file"[[:space:]]*:[[:space:]]*"[^"]*"' 2>/dev/null | \
      sed 's/.*"file"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/' | \
      sed 's/.*\///' | sort -u)

    for file in $failed_files; do
      local node_name=$(echo "$file" | sed 's/\.spec\.js$//' | sed 's/^api-//' | sed 's/registration/UI/')
      echo ""
      echo "$node_name ($file):"
      
      # Extract full error details for each failed test (title, error message, expected, received)
      # Get larger context to capture complete error information
      grep -A 200 "\"file\".*\"$file\"" "$tmp_file" 2>/dev/null | \
        grep -B 10 -A 150 '"status"[[:space:]]*:[[:space:]]*"failed"' 2>/dev/null | \
        sed -n '
          /"title"[[:space:]]*:[[:space:]]*"/{
            s/.*"title"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/  ✗ \1/p
          }
          /"message"[[:space:]]*:[[:space:]]*"/{
            s/.*"message"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/
            s/\\u001b\[[0-9;]*m//g
            s/\\033\[[0-9;]*m//g
            s/\\x1b\[[0-9;]*m//g
            s/\\n/ /g
            s/\\t/  /g
            s/^/    Error: /p
          }
          /"expected"[[:space:]]*:[[:space:]]*"/{
            s/.*"expected"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/
            s/\\u001b\[[0-9;]*m//g
            s/^/    Expected: /p
          }
          /"received"[[:space:]]*:[[:space:]]*"/{
            s/.*"received"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/
            s/\\u001b\[[0-9;]*m//g
            s/^/    Received: /p
          }
        ' | head -50
    done


    echo ""
    echo "For detailed logs, check: $LOG_OUT_DIR"
  fi

  # Extract and display passed tests (grouped by file)
  if [ "$passed_count" -gt 0 ]; then
    echo "Passed Tests:"
    echo "─────────────────────────────────────────────────────────────"
    
    local passed_files=$(grep -B 30 '"status"[[:space:]]*:[[:space:]]*"passed"' "$tmp_file" 2>/dev/null | \
      grep -o '"file"[[:space:]]*:[[:space:]]*"[^"]*"' 2>/dev/null | \
      sed 's/.*"file"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/' | \
      sed 's/.*\///' | sort -u)

    for file in $passed_files; do
      local node_name=$(echo "$file" | sed 's/\.spec\.js$//' | sed 's/^api-//' | sed 's/registration/UI/')
      local file_passed=$(grep -A 50 "\"file\".*\"$file\"" "$tmp_file" 2>/dev/null | \
        grep -c '"status"[[:space:]]*:[[:space:]]*"passed"' 2>/dev/null || echo "0")
      
      if [ "$file_passed" -gt 0 ]; then
        echo ""
        echo "$node_name ($file):"
        echo "  ✓ $file_passed test(s) passed"
      fi
    done
    echo ""
  fi
}

# Save node logs and generate test summary
save_logs_and_generate_summary() {
  echo ""
  echo "=== Saving Node Logs and Generating Test Summary ==="
  cd "$ROOT_DIR"

  # Create log output directory
  LOG_OUT_DIR="$E2E_DIR/log_out"
  mkdir -p "$LOG_OUT_DIR"

  # Save logs for all nodes
  echo "Saving node logs to $LOG_OUT_DIR..."
  for container in core session mdbin crypto cdnin stream chat payin; do
    container_name="pubsub-${container}-pw"
    if docker ps -a --format '{{.Names}}' | grep -q "^${container_name}$"; then
      docker logs "$container_name" > "$LOG_OUT_DIR/${container}.log" 2>&1 || true
      echo "  ✓ Saved ${container}.log"
    else
      echo "  ⚠ Container ${container_name} not found"
    fi
  done

  # Generate test summary from JSON results (parsed from variable, not file)
  local failed_count=0
  if [ -n "$TEST_RESULTS_JSON" ]; then
    # Extract failed count from JSON before displaying (POSIX-compliant)
    local tmp_json=$(mktemp)
    echo "$TEST_RESULTS_JSON" > "$tmp_json"
    failed_count=$(grep -o '"status"[[:space:]]*:[[:space:]]*"failed"' "$tmp_json" 2>/dev/null | wc -l | tr -d '[:space:]')
    rm -f "$tmp_json"
    # Ensure it's numeric (default to 0 if empty)
    failed_count=${failed_count:-0}
    
    # Display test summary
    parse_test_results_posix "$TEST_RESULTS_JSON"
    
    # If we found failures in the JSON, ensure TEST_EXIT_CODE reflects that
    # (This is a backup check in case the playwright exit code wasn't captured)
    if [ "$failed_count" -gt 0 ] && [ "$TEST_EXIT_CODE" -eq 0 ]; then
      echo ""
      echo -e "${RED}Warning: Found $failed_count failed test(s) in results.json but TEST_EXIT_CODE was 0${NC}"
      echo "Setting TEST_EXIT_CODE to 1 based on test results..."
      TEST_EXIT_CODE=1
    fi
  else
    echo ""
    echo "⚠ Test results JSON not available."
    echo "Results should have been extracted from the playwright container."
    echo "If extraction failed, check container logs for errors."
    echo "This indicates a hardcore setup failure - marking as E2E Error."
    # Set flag to indicate results.json was not found
    TEST_RESULTS_JSON=""
    # If we don't have results and TEST_EXIT_CODE is still 0, that's suspicious
    if [ "$TEST_EXIT_CODE" -eq 0 ]; then
      TEST_EXIT_CODE=1
    fi
  fi

  echo ""
  echo "Logs saved to: $LOG_OUT_DIR"
  echo ""
  
  # Final check: if we have failures, ensure exit code is non-zero
  if [ "$failed_count" -gt 0 ]; then
    echo ""
    echo -e "${RED}Final check: Found $failed_count failed test(s) - setting TEST_EXIT_CODE to 1${NC}"
    TEST_EXIT_CODE=1
  fi
  
  # Display final exit code status before cleanup
  echo ""
  echo "=== Final Test Exit Code Status ==="
  echo "TEST_EXIT_CODE: $TEST_EXIT_CODE"
  if [ "$TEST_EXIT_CODE" -eq 0 ]; then
    echo -e "${GREEN}All tests passed - script will exit with code 0${NC}"
  else
    echo -e "${RED}Tests failed - script will exit with code $TEST_EXIT_CODE${NC}"
  fi
  echo "==================================="
  echo ""
}

# Cleanup function called by trap on early exit
cleanup_on_early_exit() {
  local exit_code=$?
  # Only run if we have a project name set
  if [ -n "${COMPOSE_PROJECT_NAME:-}" ]; then
    echo ""
    echo "Cleaning up due to early exit (exit code: $exit_code)..."
    cd "$ROOT_DIR" 2>/dev/null || true
    
    # Stop and remove containers, images, and volumes for THIS compose project only
    # Note: --rmi all only removes images created by THIS compose project, preserving base images
    docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.pw.yml down --rmi all --volumes --remove-orphans 2>/dev/null || true
    
    # Remove playwright images by pattern (test-specific images from this run)
    # Match images that start with the project name (e.g., pubsub-e2e_test-123456-789-playwright)
    docker images --format "{{.Repository}}:{{.Tag}} {{.ID}}" 2>/dev/null | \
      grep -E "^${COMPOSE_PROJECT_NAME}-playwright|^${COMPOSE_PROJECT_NAME}_playwright" 2>/dev/null | \
      awk '{print $2}' | \
      xargs -r docker rmi -f 2>/dev/null || true
    
    # Remove any remaining containers from this test run (by project name prefix)
    docker ps -a --filter "name=$COMPOSE_PROJECT_NAME" --format "{{.ID}}" 2>/dev/null | \
      xargs -r docker rm -f 2>/dev/null || true
    
    # Remove networks created for this project (docker compose creates networks with project name prefix)
    docker network ls --filter "name=$COMPOSE_PROJECT_NAME" --format "{{.ID}}" 2>/dev/null | \
      xargs -r docker network rm 2>/dev/null || true
    
  fi
  
  # Exit with original code
  exit $exit_code
}

# Final cleanup and exit
cleanup_and_exit() {
  echo "Cleaning up resources for project: $COMPOSE_PROJECT_NAME"
  cd "$ROOT_DIR"
  

  # Stop and remove containers, images, and volumes for THIS compose project only
  # Note: --rmi all only removes images created by THIS compose project, preserving base images (node, alpine, etc.)
  echo "Stopping and removing containers, images, and volumes for this test run..."
  docker compose -p "$COMPOSE_PROJECT_NAME" -f docker-compose.pw.yml down --rmi all --volumes --remove-orphans 2>/dev/null || true

  # Explicitly remove playwright images by pattern (test-specific images from this run)
  # Match images that start with the project name (e.g., pubsub-e2e_test-123456-789-playwright)
  # Docker compose may use - or _ as separators, so we match both
  echo "Removing playwright test images for this run..."
  docker images --format "{{.Repository}}:{{.Tag}} {{.ID}}" 2>/dev/null | \
    grep -E "^${COMPOSE_PROJECT_NAME}-playwright|^${COMPOSE_PROJECT_NAME}_playwright" 2>/dev/null | \
    awk '{print $2}' | \
    xargs -r docker rmi -f 2>/dev/null || true

  # Remove any remaining containers from this test run (by project name prefix)
  echo "Removing any remaining containers from this test run..."
  docker ps -a --filter "name=$COMPOSE_PROJECT_NAME" --format "{{.ID}}" 2>/dev/null | \
    xargs -r docker rm -f 2>/dev/null || true

  # Remove networks created for this project (docker compose creates networks with project name prefix)
  echo "Removing networks for this test run..."
  docker network ls --filter "name=$COMPOSE_PROJECT_NAME" --format "{{.ID}}" 2>/dev/null | \
    xargs -r docker network rm 2>/dev/null || true

  # Note: We intentionally do NOT run global prune commands (docker container prune, docker image prune -a, etc.)
  # to preserve base images (node, alpine, docker-cli, etc.) that can be reused across test runs
  # and to avoid interfering with other concurrent e2e test runs

  # Check if results.json was found - if not, it's a hardcore setup failure
  echo ""
  echo "=== Final Exit Code Check ==="
  echo "TEST_EXIT_CODE: $TEST_EXIT_CODE"
  
  if [ -z "$TEST_RESULTS_JSON" ]; then
    echo -e "${RED}E2E Error${NC}"
    echo "Test results JSON not found - indicates hardcore setup failure."
    echo "Review logs in: $LOG_OUT_DIR"
    echo "Exiting with code 1"
    exit 1
  elif [ $TEST_EXIT_CODE -eq 0 ]; then
    echo -e "${GREEN}E2E Tests Passed!${NC}"
    echo "Exiting with code 0"
    exit 0
  else
    echo -e "${RED}E2E Tests Failed!${NC}"
    echo "Review logs in: $LOG_OUT_DIR"
    echo "Exiting with code $TEST_EXIT_CODE"
    exit $TEST_EXIT_CODE
  fi
}

# ====================
# MAIN EXECUTION FLOW
# ====================

main() {
  # Generate unique project name for complete isolation
  # Format: pubsub-e2e_test-<timestamp>-<random>
  # This ensures networks, containers, and volumes are isolated per run
  local timestamp=$(date +%s)
  local random=$(od -An -N2 -tu2 /dev/urandom | tr -d ' ')
  COMPOSE_PROJECT_NAME="pubsub-e2e_test-${timestamp}-${random}"
  echo "Using isolated project name: $COMPOSE_PROJECT_NAME"
  
  # Set up trap to ensure cleanup happens even on early exit (SIGINT, SIGTERM, or normal exit)
  trap 'cleanup_on_early_exit' EXIT INT TERM
  
  # Initialize
  setup_directories "$@"
  setup_colors "$@"
  parse_flags "$@"
  verify_docker "$@"

  # Setup environment
  setup_e2e_host "$@"
  setup_health_check_env "$@"
  HOST_IP_FOR_CLIENT="$(detect_host_ip "$@")"
  echo "Using host address for client API env: ${HOST_IP_FOR_CLIENT}"

  # Setup client and certificates
  setup_client_config "$@"
  setup_mdb_security "$@"
  setup_certificates "$@"

  # Prepare build environment
  log_client_bundle_info "$@"

  # Start services
  start_services "$@"
  verify_critical_services "$@"

  # Wait for services and run tests
  wait_for_all_services "$@" || exit 1
  run_playwright_tests "$@"

  # Post-test processing
  save_logs_and_generate_summary "$@"
  
  # Cleanup and exit
  cleanup_and_exit "$@"
}

# Execute main function
main "$@"

