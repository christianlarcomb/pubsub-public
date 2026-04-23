#!/bin/bash
# Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
# Created by: Christian Larcomb
# This file is part of PubSub and is licensed under the GNU AGPLv3.
# See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

# Server-Side Deployment Execution Script
# This script runs on the OCI server and handles:
# - Extracting deployment bundles
# - Managing Docker containers with graceful shutdowns
# - Health check verification
# - Rollback on failure
# - Deployment logging
#
# USAGE:
#   execute-deployment.sh <bundle_filename>
#
# The script expects to be in the same directory as the bundle file.
# It will extract the bundle and use the extracted files for deployment.
#
# REQUIREMENTS: Server Environment Variables
# -------------------------------------------------------
# - CI_REGISTRY - Docker registry URL (loaded from bundle's registry.credentials)
# - CI_REGISTRY_USER - Docker registry username (loaded from bundle's registry.credentials)
# - CI_REGISTRY_PASSWORD - Docker registry password (loaded from bundle's registry.credentials)
# Note: CI_REGISTRY_IMAGE and CI_COMMIT_TAG are no longer required - docker-compose.yml has image tags pre-resolved during bundle creation.
# -------------------------------------------------------

set -euo pipefail

# Configuration (hardcoded paths - must match utilities/deploy_to_oci.sh)
CONFIG_DIR="/opt/configs/pubsub"
LOG_FILE="/var/log/pubsub/deployments.log"
BACKUP_DIR="/opt/pubsub/backups"
COMPOSE_FILE="${CONFIG_DIR}/docker-compose.yml"

# Docker commands
# NOTE: On many OCI images the SSH user is not in the `docker` group, so plain `docker` fails with:
#   "permission denied while trying to connect to the docker API at unix:///var/run/docker.sock"
# We use sudo. Note: docker-compose.yml has image tags pre-resolved (no env vars needed).
DOCKER_CMD="sudo docker"
# Preserve only the variables we need for docker-compose.yml interpolation (healthchecks, etc.).
# NOTE: Service-level env_file does NOT participate in compose interpolation; this does.
DOCKER_COMPOSE_CMD="sudo --preserve-env=API_MS_SECURE_KEY docker compose"

# PubSub application services (used for in-memory image retention + pruning)
APP_SERVICES=("proxy" "client" "core" "stream" "session" "chat" "payin" "crypto" "mdbin" "cdnin" "mdb" "cdn")

# Best-effort cleanup state (used by EXIT trap)
__EXTRACT_DIR=""
__BUNDLE_FILE=""
__DEPLOY_VERSION="UNKNOWN"

cleanup_on_exit() {
  local exit_code="${1:-0}"

  # Best-effort: remove extracted bundle dir (may contain secrets) and credentials file if present
  if [[ -n "${__EXTRACT_DIR:-}" ]] && [[ -d "${__EXTRACT_DIR:-}" ]]; then
    local creds_file="${__EXTRACT_DIR}/dist/.deploy/registry.credentials"
    if [[ -f "$creds_file" ]]; then
      if command -v shred >/dev/null 2>&1; then
        shred -u "$creds_file" 2>/dev/null || rm -f "$creds_file" 2>/dev/null || true
      else
        rm -f "$creds_file" 2>/dev/null || true
      fi
    fi
    rm -rf "$__EXTRACT_DIR" 2>/dev/null || true
  fi

  # Best-effort: remove bundle after processing (it includes registry creds in dist/.deploy/)
  if [[ -n "${__BUNDLE_FILE:-}" ]] && [[ -f "${__BUNDLE_FILE:-}" ]]; then
    rm -f "$__BUNDLE_FILE" 2>/dev/null || true
  fi

  return "$exit_code"
}

# Ensure all required deployment directories exist with proper ownership
ensure_deployment_dirs_availability() {
  local current_user
  current_user=$(whoami)
  local log_dir
  log_dir=$(dirname "$LOG_FILE")
  local error_output
  
  # Create and set ownership for log directory (must be first to enable logging)
  error_output=$(sudo mkdir -p "$log_dir" 2>&1) || {
    echo "ERROR: Failed to create log directory: $log_dir" >&2
    [[ -n "$error_output" ]] && echo "Error details: $error_output" >&2
    exit 1
  }
  error_output=$(sudo chown -R "${current_user}:${current_user}" "$log_dir" 2>&1) || {
    echo "ERROR: Failed to set ownership for log directory: $log_dir" >&2
    [[ -n "$error_output" ]] && echo "Error details: $error_output" >&2
    exit 1
  }

  # Ensure the log file itself exists and is writable by the current user
  error_output=$(sudo touch "$LOG_FILE" 2>&1) || {
    echo "ERROR: Failed to create log file: $LOG_FILE" >&2
    [[ -n "$error_output" ]] && echo "Error details: $error_output" >&2
    exit 1
  }
  error_output=$(sudo chown "${current_user}:${current_user}" "$LOG_FILE" 2>&1) || {
    echo "ERROR: Failed to set ownership for log file: $LOG_FILE" >&2
    [[ -n "$error_output" ]] && echo "Error details: $error_output" >&2
    exit 1
  }
  
  # Now that log directory exists, we can use logging functions
  log_info "Ensuring deployment directories are available..."
  
  # Create and set ownership for backup directory
  if ! sudo mkdir -p "$BACKUP_DIR" 2>/dev/null; then
    log_error "Failed to create backup directory: $BACKUP_DIR"
    exit 1
  fi
  if ! sudo chown -R "${current_user}:${current_user}" "$BACKUP_DIR" 2>/dev/null; then
    log_error "Failed to set ownership for backup directory"
    exit 1
  fi
  
  # Create and set ownership for config directory
  if ! sudo mkdir -p "$CONFIG_DIR" 2>/dev/null; then
    log_error "Failed to create config directory: $CONFIG_DIR"
    exit 1
  fi
  if ! sudo chown -R "${current_user}:${current_user}" "$CONFIG_DIR" 2>/dev/null; then
    log_error "Failed to set ownership for config directory"
    exit 1
  fi
  
  log_info "All deployment directories are available"
}

# Logging function
log() {
  local level="$1"
  shift
  local message="$*"
  local timestamp=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
  
  # Ensure log file exists before writing
  if [[ ! -f "$LOG_FILE" ]]; then
    touch "$LOG_FILE" || {
      echo "ERROR: Failed to create log file: $LOG_FILE" >&2
      return 1
    }
  fi
  
  echo "[$timestamp] [$level] $message" | tee -a "$LOG_FILE" >&2
}

log_info() {
  log "INFO" "$@"
}

log_error() {
  log "ERROR" "$@" >&2
}

log_warn() {
  log "WARN" "$@"
}

# Extract bundle
# Extracts the bundle file (located in the same directory as this script) to a unique directory
extract_bundle() {
  local bundle_file="$1"
  local script_dir
  script_dir=$(dirname "$(readlink -f "$0" 2>/dev/null || echo "$0")")
  local extract_dir
  extract_dir=$(mktemp -d "${script_dir}/extracted_XXXXXXXX" 2>/dev/null) || {
    log_error "Failed to create temporary extraction directory in: $script_dir"
    return 1
  }
  
  log_info "Extracting bundle: $bundle_file"
  log_info "Extracting bundle to: $extract_dir"
  
  chmod 700 "$extract_dir" 2>/dev/null || true
  tar -xzf "$bundle_file" -C "$extract_dir" || {
    log_error "Failed to extract bundle"
    return 1
  }
  
  echo "$extract_dir"
}

# Preflight: Validate registry credentials from bundle and docker compose availability
preflight_checks() {
  local extract_dir="$1"
  
  # Check for registry credentials in bundle (not environment)
  local creds_file="${extract_dir}/dist/.deploy/registry.credentials"
  if [[ ! -f "$creds_file" ]]; then
    log_error "Registry credentials file not found in bundle"
    log_error "Expected: ${creds_file}"
    log_error "Credentials must be included in the deployment bundle"
    exit 1
  fi
  
  # Source credentials temporarily (will be deleted after use)
  log_info "Loading registry credentials from bundle"
  source "$creds_file"

  # Source service env (compose interpolation variables)
  local services_env_file="${extract_dir}/dist/.deploy/services.env"
  if [[ -f "$services_env_file" ]]; then
    log_info "Loading service env from bundle (.deploy/services.env)"
    source "$services_env_file"
  else
    log_warn "services.env not found in bundle (compose interpolation vars may be empty)"
  fi
  
  # Validate credentials are loaded
  if [[ -z "${CI_REGISTRY:-}" ]] || [[ -z "${CI_REGISTRY_USER:-}" ]] || [[ -z "${CI_REGISTRY_PASSWORD:-}" ]]; then
    log_error "Registry credentials incomplete in bundle"
    log_error "Missing one or more of: CI_REGISTRY, CI_REGISTRY_USER, CI_REGISTRY_PASSWORD"
    exit 1
  fi

  # Validate API_MS_SECURE_KEY is present for compose interpolation (healthchecks include it).
  if [[ -z "${API_MS_SECURE_KEY:-}" ]]; then
    log_error "API_MS_SECURE_KEY is not set (required for compose healthcheck headers)"
    exit 1
  fi
  
  log_info "Registry credentials loaded successfully"
  
  # Verify docker compose command is available (plugin only - modern default)
  # Note: We only support 'docker compose' (plugin) as it's the modern standard (Docker Compose V2)
  #       Legacy 'docker-compose' (standalone) is not supported
  if ! $DOCKER_COMPOSE_CMD version > /dev/null 2>&1; then
    log_error "docker compose (plugin) is not available. Please install docker-compose-plugin"
    exit 1
  fi
  log_info "docker compose (plugin) verified"

  # Health checks use curl
  if ! command -v curl >/dev/null 2>&1; then
    log_error "curl is not available but is required for health checks"
    exit 1
  fi

  # Ensure sudo is available non-interactively (we rely on it for docker + filesystem ops)
  if ! sudo -n true >/dev/null 2>&1; then
    log_error "sudo is not available non-interactively for this user. Configure passwordless sudo for deployment."
    exit 1
  fi
}

# Cleanup: Remove registry credentials file for security
cleanup_credentials() {
  local extract_dir="$1"
  local creds_file="${extract_dir}/dist/.deploy/registry.credentials"
  
  if [[ -f "$creds_file" ]]; then
    log_info "Removing registry credentials file for security"
    # Secure delete (overwrite before removal if shred is available)
    if command -v shred >/dev/null 2>&1; then
      shred -u "$creds_file" 2>/dev/null || rm -f "$creds_file"
    else
      # Fallback to regular delete
      rm -f "$creds_file"
    fi
    log_info "Registry credentials removed"
  fi
}

# Extract CI_COMMIT_TAG from bundle filename
# Bundle format: bundle.pubsub.<release type>.<yymmdd>.<hhmmss>.tar.gz
# Example: bundle.pubsub.release.241228.143052.tar.gz
extract_version_from_bundle() {
  local bundle_file="$1"
  local bundle_basename=$(basename "$bundle_file" .gpg)
  # Remove bundle. prefix and .tar.gz suffix
  local version="${bundle_basename#bundle.}"
  version="${version%.tar.gz}"
  echo "$version"
}


# Backup current configuration
backup_config() {
  local backup_name="backup_$(date +%Y%m%d_%H%M%S)"
  local backup_path="${BACKUP_DIR}/${backup_name}"
  
  log_info "Creating backup: $backup_path"
  mkdir -p "$backup_path"
  
  # Backup docker-compose.yml if it exists
  if [[ -f "$COMPOSE_FILE" ]]; then
    cp "$COMPOSE_FILE" "$backup_path/"
  fi
  
  echo "$backup_path"
}

# Capture image IDs for currently-running containers of our app services.
# This is used to keep exactly (previous running) + (current running) app images on the node.
capture_running_app_image_ids() {
  local -a ids=()

  for svc in "${APP_SERVICES[@]}"; do
    local cid=""
    cid="$($DOCKER_COMPOSE_CMD -f "$COMPOSE_FILE" ps -q "$svc" 2>/dev/null || true)"
    [[ -z "$cid" ]] && continue

    # Full immutable image ID backing the container (e.g., sha256:...)
    local img_id=""
    img_id="$($DOCKER_CMD inspect --format '{{.Image}}' "$cid" 2>/dev/null || true)"
    [[ -n "$img_id" ]] && ids+=("$img_id")
  done

  if [[ ${#ids[@]} -eq 0 ]]; then
    return 0
  fi

  printf '%s\n' "${ids[@]}" | sort -u
}

# Post-success prune: keep only previous+current application images (by image ID), prune the rest (images-only).
prune_old_app_images_by_id() {
  local pre_ids="${1:-}"
  local post_ids="${2:-}"

  declare -A keep=()
  local id=""

  while IFS= read -r id; do
    [[ -n "$id" ]] && keep["$id"]=1
  done <<< "$pre_ids"

  while IFS= read -r id; do
    [[ -n "$id" ]] && keep["$id"]=1
  done <<< "$post_ids"

  log_info "---------------------------------------------------"
  log_info "post-deploy image prune (keep previous+current)"
  log_info "keep image ids:"
  for id in "${!keep[@]}"; do
    log_info "  - $id"
  done
  log_info "---------------------------------------------------"

  # Only target PubSub app images by repo/tag; do NOT touch base images like node/nginx.
  # Matches both "service:tag" and ".../service:tag" forms.
  local services_regex='(^|/)(proxy|client|core|crypto|session|chat|payin|mdbin|cdnin|mdb|cdn|stream):'

  # Iterate over app image refs + full IDs, pruning anything not in keep-set.
  # Using --no-trunc ensures full sha256 IDs for exact matching.
  local line=""
  local ref=""
  local img_id=""
  while IFS= read -r line; do
    [[ -z "$line" ]] && continue

    ref="${line%% *}"
    img_id="${line#* }"

    # Defensive: skip malformed rows
    [[ -z "$ref" ]] && continue
    [[ -z "$img_id" ]] && continue

    # Keep anything in our keep-set; otherwise delete this tag/ref.
    if [[ -z "${keep["$img_id"]+x}" ]]; then
      log_info "pruning old app image ref: $ref (id=$img_id)"
      $DOCKER_CMD image rm "$ref" >/dev/null 2>&1 || log_warn "Failed to remove $ref (may still be referenced)"
    fi
  done < <($DOCKER_CMD images --no-trunc --format '{{.Repository}}:{{.Tag}} {{.ID}}' | grep -E "$services_regex" | sort -u)

  # Cleanup dangling layers left behind by tag removals (safe; does not remove tagged images).
  $DOCKER_CMD image prune -f >/dev/null 2>&1 || true
  log_info "post-deploy image prune complete"
}

# Pull Docker images from registry
pull_images() {
  local extract_dir="$1"
  local compose_file="${extract_dir}/dist/docker-compose.yml"
  
  log_info "Pulling Docker images from registry"
  
  # Credentials are already loaded from bundle in preflight_checks()
  # No need to validate here - they're guaranteed to exist
  
  # Login to registry
  echo "$CI_REGISTRY_PASSWORD" | $DOCKER_CMD login -u "$CI_REGISTRY_USER" "$CI_REGISTRY" --password-stdin || {
    log_error "Failed to login to Docker registry"
    return 1
  }
  
  # Pull images using docker compose (reads image tags directly from docker-compose.yml)
  # This is simpler and more reliable than manually constructing image names.
  # Note: docker-compose.yml has image tags pre-resolved during bundle creation.
  # We use the compose file from the extracted bundle (before it's copied to CONFIG_DIR).
  if [[ ! -f "$compose_file" ]]; then
    log_error "docker-compose.yml not found in bundle: $compose_file"
    return 1
  fi
  
  $DOCKER_COMPOSE_CMD -f "$compose_file" pull || {
    log_error "Failed to pull images from registry"
    return 1
  }
  
  log_info "All images pulled successfully"
}

# Update configuration files
update_configs() {
  local extract_dir="$1"
  
  log_info "Updating configuration files"

  # Update configuration files (bundle structure mirrors application structure)
  # Copy entire dist structure to CONFIG_DIR, preserving directory hierarchy
  # This includes: docker-compose.yml, proxy/, client/, api/*/, etc.
  if [[ -d "${extract_dir}/dist" ]]; then
    # Guarantee fresh configs: wipe CONFIG_DIR and copy the new dist/ tree in.
    # Copy all files from dist/ to CONFIG_DIR, preserving structure
    # Using cp -r for maximum compatibility (rsync may not be available on minimal systems)
    mkdir -p "${CONFIG_DIR}"
    rm -rf "${CONFIG_DIR:?}/"* 2>/dev/null || true
    # Use /./ to include dotfiles (e.g. .env) as well
    cp -a "${extract_dir}/dist/." "${CONFIG_DIR}/" || {
      log_error "Failed to copy configuration files"
      return 1
    }

    # Lock down copied service env (compose interpolation vars)
    if [[ -f "${CONFIG_DIR}/.deploy/services.env" ]]; then
      chmod 600 "${CONFIG_DIR}/.deploy/services.env" 2>/dev/null || true
    fi
    
    # Verify docker-compose.yml was copied
    if [[ ! -f "$COMPOSE_FILE" ]]; then
      log_error "docker-compose.yml not found after copying dist/ structure"
      return 1
    fi
    log_info "Updated docker-compose.yml and all configuration files"
    
    # Ensure proper permissions on sensitive files
    if [[ -f "${CONFIG_DIR}/api/mdb/auth/security.keyfile" ]]; then
      chmod 600 "${CONFIG_DIR}/api/mdb/auth/security.keyfile"
      log_info "Set permissions on MongoDB keyfile"
    fi
    
    if [[ -d "${CONFIG_DIR}/proxy/certs" ]]; then
      chmod 600 "${CONFIG_DIR}/proxy/certs/"* 2>/dev/null || true
      log_info "Set permissions on certificates"
    fi
    
    log_info "Updated all configuration files (mirrored application structure)"
  fi
}

# Stop containers in dependency order (reverse of startup)
stop_containers() {
  log_info "Stopping containers in dependency order"
  
  # Stop in reverse dependency order
  local stop_order=("proxy" "client" "core" "stream" "session" "chat" "payin" "crypto" "mdbin" "cdnin" "mdb" "cdn")
  
  for service in "${stop_order[@]}"; do
    if $DOCKER_COMPOSE_CMD -f "$COMPOSE_FILE" ps "$service" 2>/dev/null | grep -Eq "(Up|running)"; then
      log_info "Stopping service: $service"
      $DOCKER_COMPOSE_CMD -f "$COMPOSE_FILE" stop "$service" || log_warn "Failed to stop $service"
    fi
  done
  
  log_info "All containers stopped"
  
  # Remove all containers managed by this compose file (handles stopped containers)
  log_info "Removing containers to prevent name conflicts"
  $DOCKER_COMPOSE_CMD -f "$COMPOSE_FILE" down --remove-orphans 2>/dev/null || log_warn "Failed to remove containers via compose down"
  
  # Explicitly remove containers by name as fallback (handles containers not managed by compose)
  # This ensures no name conflicts even if containers exist outside compose management
  for service in "${stop_order[@]}"; do
    local container_id=""
    container_id=$($DOCKER_CMD ps -a --filter "name=^${service}$" --format "{{.ID}}" 2>/dev/null | head -1)
    if [[ -n "$container_id" ]]; then
      log_info "Removing existing container: $service (ID: $container_id)"
      $DOCKER_CMD rm -f "$container_id" 2>/dev/null || log_warn "Failed to remove container $service"
    fi
  done
  
  log_info "All containers removed"
}

# Start containers in dependency order
start_containers() {
  log_info "Starting containers in dependency order"
  
  # Start in dependency order
  $DOCKER_COMPOSE_CMD -f "$COMPOSE_FILE" up -d mdb cdn || {
    log_error "Failed to start infrastructure services"
    return 1
  }
  
  sleep 5  # Give infrastructure time to start
  
  $DOCKER_COMPOSE_CMD -f "$COMPOSE_FILE" up -d stream || {
    log_error "Failed to start stream service"
    return 1
  }
  
  sleep 5  # Give stream time to start
  
  $DOCKER_COMPOSE_CMD -f "$COMPOSE_FILE" up -d crypto mdbin cdnin session chat payin || {
    log_error "Failed to start backend services"
    return 1
  }
  
  sleep 5  # Give backend services time to start
  
  $DOCKER_COMPOSE_CMD -f "$COMPOSE_FILE" up -d core || {
    log_error "Failed to start core service"
    return 1
  }
  
  sleep 5  # Give core time to start
  
  $DOCKER_COMPOSE_CMD -f "$COMPOSE_FILE" up -d client proxy || {
    log_error "Failed to start client and proxy"
    return 1
  }
  
  log_info "All containers started"
}

# Wait for health checks
wait_for_health() {
  log_info "Waiting for containers to become healthy (docker healthchecks)"
  
  local max_wait=300  # 5 minutes
  local elapsed=0
  local interval=5
  
  while [[ $elapsed -lt $max_wait ]]; do
    local unready=()
    local service
    
    for service in "${APP_SERVICES[@]}"; do
      # Prefer Docker health status when present; otherwise fall back to container status.
      local status=""
      status=$($DOCKER_CMD inspect "$service" --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' 2>/dev/null || echo "missing")
      
      case "$status" in
        healthy|running)
          # running is treated as OK for containers without healthchecks
          ;;
        *)
          unready+=("${service}(${status})")
          ;;
      esac
    done
    
    if [[ ${#unready[@]} -eq 0 ]]; then
      log_info "All containers healthy"
      return 0
    fi
    
    log_info "Waiting for health checks... (${elapsed}s/${max_wait}s) Unready: ${unready[*]}"
    sleep "$interval"
    elapsed=$((elapsed + interval))
  done
  
  log_error "Health checks did not pass within timeout"
  $DOCKER_CMD ps -a --format "table {{.Names}}\t{{.Status}}\t{{.Image}}" 2>/dev/null || true
  return 1
}

# Rollback to previous configuration
rollback() {
  local backup_path="$1"
  
  log_warn "Rolling back to previous configuration"
  
  if [[ -f "${backup_path}/docker-compose.yml" ]]; then
    cp "${backup_path}/docker-compose.yml" "$COMPOSE_FILE"
    log_info "Restored docker-compose.yml from backup"
  fi
  
  # Remove existing containers before starting rollback to prevent name conflicts
  log_info "Removing existing containers before rollback"
  $DOCKER_COMPOSE_CMD -f "$COMPOSE_FILE" down --remove-orphans 2>/dev/null || true
  
  # Explicitly remove containers by name as fallback (handles containers not managed by compose)
  for service in "${APP_SERVICES[@]}"; do
    local container_id=""
    container_id=$($DOCKER_CMD ps -a --filter "name=^${service}$" --format "{{.ID}}" 2>/dev/null | head -1)
    if [[ -n "$container_id" ]]; then
      log_info "Removing existing container: $service (ID: $container_id)"
      $DOCKER_CMD rm -f "$container_id" 2>/dev/null || true
    fi
  done
  
  $DOCKER_COMPOSE_CMD -f "$COMPOSE_FILE" up -d || {
    log_error "Failed to start containers during rollback"
    return 1
  }
  
  log_warn "Rollback completed"
}

# Cleanup extracted files
cleanup() {
  local extract_dir="$1"
  local bundle_file="$2"
  
  log_info "Cleaning up deployment files"
  
  # Remove extracted directory
  rm -rf "$extract_dir"
  
  # Remove processed bundle (only if provided)
  if [[ -n "$bundle_file" ]] && [[ -f "$bundle_file" ]]; then
    rm -f "$bundle_file"
  fi
  
  log_info "Cleanup completed"
}

# Main deployment function
main() {
  local bundle_filename
  local bundle_file
  local extract_dir
  local backup_path
  local deployment_start=$(date +%s)
  local version="UNKNOWN"
  local pre_image_ids=""
  local post_image_ids=""

  # Ensure all required directories exist with proper ownership (must be before any logging)
  ensure_deployment_dirs_availability

  # Always cleanup extracted bundle dir + credentials (and bundle file) even if the script fails mid-run
  trap 'cleanup_on_exit $?' EXIT INT TERM

  log_info "=========================================="
  log_info "Starting deployment"
  log_info "=========================================="
  
  # Require bundle filename as argument
  if [[ $# -lt 1 ]] || [[ -z "$1" ]]; then
    log_error "Usage: $0 <bundle_filename>"
    log_error "The bundle file must be in the same directory as this script"
    exit 1
  fi
  
  bundle_filename="$1"
  
  # Determine script directory and construct full path to bundle file
  local script_dir
  script_dir=$(dirname "$(readlink -f "$0" 2>/dev/null || echo "$0")")
  bundle_file="${script_dir}/${bundle_filename}"
  __BUNDLE_FILE="$bundle_file"
  
  if [[ ! -f "$bundle_file" ]]; then
    log_error "Bundle file not found: $bundle_file"
    log_error "Expected bundle file in script directory: $script_dir"
    exit 1
  fi
  
  log_info "Using bundle file: $bundle_file"
  
  # Extract bundle
  extract_dir=$(extract_bundle "$bundle_file") || {
    log_error "Failed to extract bundle"
    exit 1
  }
  __EXTRACT_DIR="$extract_dir"
  log_info "Extracted bundle to: $extract_dir"
  
  # Extract version from bundle filename
  version=$(extract_version_from_bundle "$bundle_file")
  if [[ -z "$version" ]] || [[ "$version" == "bundle" ]]; then
    log_warn "Could not extract version from bundle filename, using UNKNOWN"
    version="UNKNOWN"
  fi
  __DEPLOY_VERSION="$version"
  
  log_info "Version: $version"
  log_info "=========================================="
  
  # Run preflight checks with extract_dir (loads credentials from bundle)
  preflight_checks "$extract_dir" || {
    log_error "Preflight checks failed"
    exit 1
  }

  # Capture "previous" running image ids before pulling/stopping (rollback set)
  pre_image_ids="$(capture_running_app_image_ids || true)"
  if [[ -n "${pre_image_ids:-}" ]]; then
    log_info "Captured pre-deploy running app image ids:"
    while IFS= read -r id; do
      [[ -n "$id" ]] && log_info "  - $id"
    done <<< "$pre_image_ids"
  else
    log_warn "No pre-deploy running app image ids captured (services may not be running yet)"
  fi
  
  # Backup current configuration
  backup_path=$(backup_config)
  
  # Pull new images (docker-compose.yml has image tags pre-resolved)
  pull_images "$extract_dir" || {
    log_error "Failed to pull images"
    cleanup "$extract_dir" "$bundle_file"
    exit 1
  }
  
  # Cleanup credentials immediately after successful image pull
  cleanup_credentials "$extract_dir"
  
  # Update configuration files
  update_configs "$extract_dir" || {
    log_error "Failed to update configuration files"
    rollback "$backup_path"
    cleanup "$extract_dir" "$bundle_file"
    exit 1
  }
  
  # Stop containers
  stop_containers || {
    log_error "Failed to stop containers"
    rollback "$backup_path"
    cleanup "$extract_dir" "$bundle_file"
    exit 1
  }
  
  # Start containers
  start_containers || {
    log_error "Failed to start containers"
    rollback "$backup_path"
    cleanup "$extract_dir" "$bundle_file"
    exit 1
  }
  
  # Wait for health checks
  if ! wait_for_health; then
    log_error "Health checks failed"
    rollback "$backup_path"
    cleanup "$extract_dir" "$bundle_file"
    exit 1
  fi

  # Capture "current" running image ids after successful deploy (current set)
  post_image_ids="$(capture_running_app_image_ids || true)"
  if [[ -n "${post_image_ids:-}" ]]; then
    log_info "Captured post-deploy running app image ids:"
    while IFS= read -r id; do
      [[ -n "$id" ]] && log_info "  - $id"
    done <<< "$post_image_ids"
  else
    log_warn "No post-deploy running app image ids captured (unexpected; services may not be running)"
  fi

  # Post-success prune (images-only): keep previous+current app images, purge the rest.
  prune_old_app_images_by_id "${pre_image_ids:-}" "${post_image_ids:-}" || log_warn "Image pruning encountered issues (deployment still succeeded)"
  
  # Cleanup
  cleanup "$extract_dir" "$bundle_file"
  
  local deployment_end=$(date +%s)
  local duration=$((deployment_end - deployment_start))
  
  log_info "=========================================="
  log_info "Deployment completed successfully"
  log_info "Version: $version"
  log_info "Duration: ${duration}s"
  log_info "=========================================="
}

# Run main function with all arguments
main "$@"

