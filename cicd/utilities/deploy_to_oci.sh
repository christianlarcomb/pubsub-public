#!/bin/bash
# Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
# Created by: Christian Larcomb
# This file is part of PubSub and is licensed under the GNU AGPLv3.
# See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

# OCI Deployment Script
# This script handles deployment bundle creation and transmission:
# 1. Collect files and create deploy bundle (assumes .env files already generated)
# 2. Archive bundle
# 3. Check server readiness (Docker, directories, volumes)
# 4. Transmit to OCI compute instance and execute deployment
#
# NOTE: This script assumes .env files have already been generated and populated
#       by the GitLab CI stage (via utilities/multi.gen_envs.sh and utilities/ci.apply_env_overrides.sh)
#       before this script is called. It only copies existing files, it does not
#       generate or substitute environment variables.
#
# REQUIREMENTS: CICD > Variables
# -------------------------------------------------------
# CLIENT NODE:
# - ENV_REACT_APP_HCAPTCHA_SITE_KEY
#
# ALL NODES (API_MS_SECURE_KEY):
# - ENV_API_MS_SECURE_KEY (large hash - should already be configured in GitLab)
#
# CORE NODE:
# - ENV_API_INVITE_ONLY_MODE
# - ENV_API_HCAPTCHA_SECRET
# - ENV_API_ENTRA_TENANT_ID (Microsoft Graph / Email)
# - ENV_API_ENTRA_CLIENT_ID (Microsoft Graph / Email)
# - ENV_API_ENTRA_CLIENT_SECRET (Microsoft Graph / Email)
# - ENV_API_MAIL_SENDER_SECURITY (Email sender address)
# - ENV_API_MAIL_SENDER_NOTIFICATIONS (Email sender address)
#
# CRYPTO NODE:
# - ENV_API_DATA_SALT (SHA256 hash seed)
# - ENV_API_JWT_SECRET (JSON Web Token secret)
# Note: ENV_API_SALT_ROUNDS is a CI/CD variable that overrides .template.env values
#
# MDB NODE:
# - ENV_API_DB_ADMIN_PASS (MongoDB admin password)
# - ENV_API_DB_APPACCESS_PASS (MongoDB app access password)
# - ENV_API_DATA_SALT (Cryptographic salt for encryption - used at build time)
# - ENV_API_SALT_ROUNDS (Bcrypt salt rounds - CI/CD variable that overrides .template.env values)
# - ENV_API_USER_ROOT_PASS (Plain text root user password - encrypted at build time)
# - ENV_API_USER_MOD_PASS (Plain text moderator user password - encrypted at build time)
# - ENV_API_USER_DEFAULT_PASS (Plain text default user password - encrypted at build time)
# - ENV_API_USER_BANNED_PASS (Plain text banned user password - encrypted at build time)
# Note: ENV_API_NODE_ENV is a CI/CD variable set dynamically based on tag type ('release' or 'release-candidate')
#
# MDBIN NODE:
# - ENV_API_DB_APPACCESS_PASS (MongoDB app access password - same as MDB)
# - ENV_API_MDB_USR_AND_PASS (MongoDB connection string format: appAccess:PASSWORD)
# - ENV_API_MDB_USER_LIMIT (User limit: 25 for release-candidate, 100 for release)
# Note: API_DATA_SALT and API_JWT_SECRET ARE currently used in MDBIN (in middleware.js)
#       but ideally should be refactored to use the Crypto node for all crypto operations
#
# PAYIN NODE:
# - ENV_API_STRIPE_SECRET_KEY
# - ENV_API_STRIPE_WEBHOOK_SECRET
# - ENV_API_STRIPE_WEBHOOK_ENDPOINT_RNDM_STR
# - ENV_API_STRIPE_REDIRECT_URL
# - ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_F
# - ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_R
# - ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_E1
# - ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_E2
# - ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_D
# - ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_O
# - ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_M
# - ENV_API_STRIPE_PRICE_ID_TIER_1_SUBS
# - ENV_API_STRIPE_PRICE_ID_TIER_1_GIFT
# - ENV_API_STRIPE_PRICE_ID_TIER_2_SUBS
# - ENV_API_STRIPE_PRICE_ID_TIER_2_SUBS_ADS
# - ENV_API_STRIPE_PRICE_ID_TIER_2_GIFT
# - ENV_API_STRIPE_PRICE_ID_TIER_3_SUBS
# - ENV_API_STRIPE_PRICE_ID_TIER_3_SUBS_ADS
# - ENV_API_STRIPE_PRICE_ID_TIER_3_GIFT
# - ENV_API_STRIPE_PRICE_ID_TIER_4_SUBS
# - ENV_API_STRIPE_PRICE_ID_TIER_4_SUBS_ADS
# - ENV_API_STRIPE_PRICE_ID_TIER_4_GIFT
# - ENV_API_STRIPE_PRICE_ID_TIER_5_SUBS
# - ENV_API_STRIPE_PRICE_ID_TIER_5_SUBS_ADS
# - ENV_API_STRIPE_PRICE_ID_TIER_5_GIFT
# - ENV_API_STRIPE_PRICE_ID_TIER_6_SUBS
# - ENV_API_STRIPE_PRICE_ID_TIER_6_SUBS_ADS
# - ENV_API_STRIPE_PRICE_ID_TIER_6_GIFT
#
# SESSION NODE:
# - ENV_NCMEC_COMPANY_CONTACT_EMAIL (NCMEC reporting)
# - ENV_NCMEC_USER (NCMEC reporting)
# - ENV_NCMEC_PASS (NCMEC reporting)
# - ENV_NCMEC_BASE (NCMEC API endpoint: https://exttest.cybertip.org/ispws for testing, https://www.cybertip.org/ispws for production)
#
# CI/CD ENVIRONMENT VARIABLES (set dynamically in pipeline, override docker-compose.yml defaults):
# - ENV_API_NODE_ENV: Set to 'release' or 'release-candidate' based on CI_COMMIT_TAG
# - ENV_API_SALT_ROUNDS: CI/CD variable that overrides .template.env values (set to appropriate production value)
# -------------------------------------------------------
# - DEPLOY_SSH_PRIVATE_KEY_BASE64_ENC - SSH private key for OCI server access (base64-encoded)
# - DEPLOY_OCI_URI - OCI server URI (passed via --oci-uri flag)
# - DEPLOY_SSL_CERT_BASE64 - SSL certificate (.pem) for current environment (base64-encoded, environment-scoped)
# - DEPLOY_SSL_KEY_BASE64 - SSL private key (.key) for current environment (base64-encoded, environment-scoped)
# - DEPLOY_MONGODB_KEYFILE_BASE64 - MongoDB replica set keyfile for current environment (base64-encoded, environment-scoped)
# -------------------------------------------------------

set -euo pipefail

# Global variables (used across multiple functions)
SSH_USER=""
SSH_HOST=""
SSH_PORT="22"
SSH_KEY_FILE=""
SSH_OPTS=""
CONFIG_DIR="/opt/configs/pubsub"
DEPLOY_REMOTE_PATH="/opt/pubsub/deploy"
BUNDLE_NAME=""
OS_INFO=""
DOCKER_COMPOSE_CMD=""

# Parse command line arguments
parse_args() {
  local OCI_URI=""
  while [[ $# -gt 0 ]]; do
    case $1 in
      --oci-uri=*)
        OCI_URI="${1#*=}"
        shift
        ;;
      --oci-uri)
        OCI_URI="$2"
        shift 2
        ;;
      *)
        echo "Unknown option: $1"
        echo "Usage: $0 --oci-uri=user@host:port"
        exit 1
        ;;
    esac
  done

  if [[ -z "$OCI_URI" ]]; then
    echo "Error: --oci-uri is required"
    echo "Usage: $0 --oci-uri=user@host:port"
    exit 1
  fi

  # Parse OCI URI (format: user@host:port or user@host)
  if [[ "$OCI_URI" =~ ^([^@]+)@([^:]+)(:([0-9]+))?$ ]]; then
    SSH_USER="${BASH_REMATCH[1]}"
    SSH_HOST="${BASH_REMATCH[2]}"
    SSH_PORT="${BASH_REMATCH[4]:-22}"
  else
    echo "Error: Invalid OCI URI format: $OCI_URI"
    echo "Expected format: user@host:port or user@host"
    exit 1
  fi
}

# Validate required environment variables
validate_requirements() {
  local MISSING_VARS=()

  # Deployment infrastructure variables
  [[ -z "${DEPLOY_SSH_PRIVATE_KEY_BASE64_ENC:-}" ]] && MISSING_VARS+=("DEPLOY_SSH_PRIVATE_KEY_BASE64_ENC")
  [[ -z "${DEPLOY_SSH_KNOWN_HOSTS:-}" ]] && MISSING_VARS+=("DEPLOY_SSH_KNOWN_HOSTS")

  # Registry credentials for deployment (environment-scoped)
  [[ -z "${DEPLOY_TOKEN_REGISTRY_USER:-}" ]] && MISSING_VARS+=("DEPLOY_TOKEN_REGISTRY_USER")
  [[ -z "${DEPLOY_TOKEN_REGISTRY_PASSWORD:-}" ]] && MISSING_VARS+=("DEPLOY_TOKEN_REGISTRY_PASSWORD")

  # SSL/TLS certificates and MongoDB keyfile (environment-scoped)
  [[ -z "${DEPLOY_SSL_CERT_BASE64:-}" ]] && MISSING_VARS+=("DEPLOY_SSL_CERT_BASE64")
  [[ -z "${DEPLOY_SSL_KEY_BASE64:-}" ]] && MISSING_VARS+=("DEPLOY_SSL_KEY_BASE64")
  [[ -z "${DEPLOY_MONGODB_KEYFILE_BASE64:-}" ]] && MISSING_VARS+=("DEPLOY_MONGODB_KEYFILE_BASE64")

  # Client node variables
  [[ -z "${ENV_REACT_APP_HCAPTCHA_SITE_KEY:-}" ]] && MISSING_VARS+=("ENV_REACT_APP_HCAPTCHA_SITE_KEY")

  # All nodes (API_MS_SECURE_KEY)
  [[ -z "${ENV_API_MS_SECURE_KEY:-}" ]] && MISSING_VARS+=("ENV_API_MS_SECURE_KEY")
  [[ -z "${ENV_API_NODE_ENV:-}" ]] && MISSING_VARS+=("ENV_API_NODE_ENV")

  # Core node variables
  [[ -z "${ENV_API_INVITE_ONLY_MODE:-}" ]] && MISSING_VARS+=("ENV_API_INVITE_ONLY_MODE")
  [[ -z "${ENV_API_HCAPTCHA_SECRET:-}" ]] && MISSING_VARS+=("ENV_API_HCAPTCHA_SECRET")
  [[ -z "${ENV_API_ENTRA_TENANT_ID:-}" ]] && MISSING_VARS+=("ENV_API_ENTRA_TENANT_ID")
  [[ -z "${ENV_API_ENTRA_CLIENT_ID:-}" ]] && MISSING_VARS+=("ENV_API_ENTRA_CLIENT_ID")
  [[ -z "${ENV_API_ENTRA_CLIENT_SECRET:-}" ]] && MISSING_VARS+=("ENV_API_ENTRA_CLIENT_SECRET")
  [[ -z "${ENV_API_MAIL_SENDER_SECURITY:-}" ]] && MISSING_VARS+=("ENV_API_MAIL_SENDER_SECURITY")
  [[ -z "${ENV_API_MAIL_SENDER_NOTIFICATIONS:-}" ]] && MISSING_VARS+=("ENV_API_MAIL_SENDER_NOTIFICATIONS")

  # Crypto node variables
  [[ -z "${ENV_API_DATA_SALT:-}" ]] && MISSING_VARS+=("ENV_API_DATA_SALT")
  [[ -z "${ENV_API_JWT_SECRET:-}" ]] && MISSING_VARS+=("ENV_API_JWT_SECRET")

  # MDB node variables
  [[ -z "${ENV_API_DATA_SALT:-}" ]] && MISSING_VARS+=("ENV_API_DATA_SALT")
  [[ -z "${ENV_API_SALT_ROUNDS:-}" ]] && MISSING_VARS+=("ENV_API_SALT_ROUNDS")
  [[ -z "${ENV_API_DB_ADMIN_PASS:-}" ]] && MISSING_VARS+=("ENV_API_DB_ADMIN_PASS")
  [[ -z "${ENV_API_DB_APPACCESS_PASS:-}" ]] && MISSING_VARS+=("ENV_API_DB_APPACCESS_PASS")
  [[ -z "${ENV_API_USER_ROOT_PASS:-}" ]] && MISSING_VARS+=("ENV_API_USER_ROOT_PASS")
  [[ -z "${ENV_API_USER_MOD_PASS:-}" ]] && MISSING_VARS+=("ENV_API_USER_MOD_PASS")
  [[ -z "${ENV_API_USER_DEFAULT_PASS:-}" ]] && MISSING_VARS+=("ENV_API_USER_DEFAULT_PASS")
  [[ -z "${ENV_API_USER_BANNED_PASS:-}" ]] && MISSING_VARS+=("ENV_API_USER_BANNED_PASS")

  # MDBIN node variables
  [[ -z "${ENV_API_MDB_USR_AND_PASS:-}" ]] && MISSING_VARS+=("ENV_API_MDB_USR_AND_PASS")
  [[ -z "${ENV_API_MDB_USER_LIMIT:-}" ]] && MISSING_VARS+=("ENV_API_MDB_USER_LIMIT")

  # PayIn node variables
  [[ -z "${ENV_API_STRIPE_SECRET_KEY:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_SECRET_KEY")
  [[ -z "${ENV_API_STRIPE_WEBHOOK_SECRET:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_WEBHOOK_SECRET")
  [[ -z "${ENV_API_STRIPE_WEBHOOK_ENDPOINT_RNDM_STR:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_WEBHOOK_ENDPOINT_RNDM_STR")
  [[ -z "${ENV_API_STRIPE_REDIRECT_URL:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_REDIRECT_URL")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_F:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_F")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_R:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_R")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_E1:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_E1")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_E2:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_E2")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_D:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_D")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_O:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_O")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_M:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_M")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_TIER_1_SUBS:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_TIER_1_SUBS")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_TIER_1_GIFT:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_TIER_1_GIFT")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_TIER_2_SUBS:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_TIER_2_SUBS")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_TIER_2_SUBS_ADS:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_TIER_2_SUBS_ADS")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_TIER_2_GIFT:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_TIER_2_GIFT")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_TIER_3_SUBS:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_TIER_3_SUBS")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_TIER_3_SUBS_ADS:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_TIER_3_SUBS_ADS")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_TIER_3_GIFT:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_TIER_3_GIFT")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_TIER_4_SUBS:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_TIER_4_SUBS")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_TIER_4_SUBS_ADS:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_TIER_4_SUBS_ADS")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_TIER_4_GIFT:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_TIER_4_GIFT")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_TIER_5_SUBS:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_TIER_5_SUBS")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_TIER_5_SUBS_ADS:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_TIER_5_SUBS_ADS")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_TIER_5_GIFT:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_TIER_5_GIFT")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_TIER_6_SUBS:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_TIER_6_SUBS")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_TIER_6_SUBS_ADS:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_TIER_6_SUBS_ADS")
  [[ -z "${ENV_API_STRIPE_PRICE_ID_TIER_6_GIFT:-}" ]] && MISSING_VARS+=("ENV_API_STRIPE_PRICE_ID_TIER_6_GIFT")

  # Session node variables
  [[ -z "${ENV_NCMEC_COMPANY_CONTACT_EMAIL:-}" ]] && MISSING_VARS+=("ENV_NCMEC_COMPANY_CONTACT_EMAIL")
  [[ -z "${ENV_NCMEC_USER:-}" ]] && MISSING_VARS+=("ENV_NCMEC_USER")
  [[ -z "${ENV_NCMEC_PASS:-}" ]] && MISSING_VARS+=("ENV_NCMEC_PASS")
  [[ -z "${ENV_NCMEC_BASE:-}" ]] && MISSING_VARS+=("ENV_NCMEC_BASE")

  # Check if any variables are missing
  if [[ ${#MISSING_VARS[@]} -gt 0 ]]; then
    echo "=========================================="
    echo "ERROR: Missing required CI/CD variables"
    echo "=========================================="
    echo ""
    echo "The following required variables are not set:"
    echo ""
    for var in "${MISSING_VARS[@]}"; do
      echo "  - $var"
    done
    echo ""
    echo "Please configure these variables in GitLab CI/CD settings"
    echo "before running the deployment."
    echo "=========================================="
    exit 1
  fi
}

# Validate tag name format
# Expected format: pubsub.<release-type>.<yymmdd>.<hhmmss>
# Where release-type is 'release' or 'release-candidate'
validate_tag_name() {
  local tag="${CI_COMMIT_TAG:-}"
  
  if [[ -z "$tag" ]]; then
    echo "ERROR: CI_COMMIT_TAG is not set"
    echo "Tag name validation failed"
    exit 1
  fi
  
  # Pattern: pubsub.<release-type>.<yymmdd>.<hhmmss>
  # release-type: release or release-candidate
  # yymmdd: 6 digits (year, month, day)
  # hhmmss: 6 digits (hour, minute, second)
  if [[ ! "$tag" =~ ^pubsub\.(release|release-candidate)\.[0-9]{6}\.[0-9]{6}$ ]]; then
    echo "ERROR: CI_COMMIT_TAG does not match required format"
    echo "Expected format: pubsub.<release-type>.<yymmdd>.<hhmmss>"
    echo "  - release-type must be 'release' or 'release-candidate'"
    echo "  - yymmdd must be 6 digits (e.g., 260105)"
    echo "  - hhmmss must be 6 digits (e.g., 094833)"
    echo ""
    echo "Current tag: $tag"
    echo "Example valid tags:"
    echo "  - pubsub.release.260105.094833"
    echo "  - pubsub.release-candidate.260105.094833"
    exit 1
  fi
  
  echo "Tag name validation passed: $tag"
}

# Setup bundle filename
# Format: bundle.<version>.tar.gz (e.g., bundle.pubsub.release.241228.143052.tar.gz)
setup_bundle_name() {
  BUNDLE_NAME="bundle.${CI_COMMIT_TAG:-NO_TAG}.tar.gz"
}

# Step 1: Fetch necessary files and create deploy bundle
create_bundle() {
  echo ""
  echo "Step 1: Creating deploy bundle..."

  # Create dist directory structure (mirrors application structure)
  mkdir -p dist/proxy/certs
  mkdir -p dist/client
  mkdir -p dist/api/core
  mkdir -p dist/api/crypto
  mkdir -p dist/api/session
  mkdir -p dist/api/stream
  mkdir -p dist/api/mdbin
  mkdir -p dist/api/cdnin
  mkdir -p dist/api/chat
  mkdir -p dist/api/payin
  mkdir -p dist/api/mdb/auth
  mkdir -p dist/api/cdn

  # 1.1) Copy the shared deploy compose file and launch configs/scripts.
  local deploy_compose_file="docker-compose.deploy.release_and_release_candidate.yml"
  cp "$deploy_compose_file" dist/docker-compose.yml || { echo "Error: ${deploy_compose_file} not found"; exit 1; }
  
  # Resolve environment variables in docker-compose.yml (bake in CI_REGISTRY_IMAGE and CI_COMMIT_TAG)
  # This eliminates the need for these env vars on the remote server.
  if [[ -z "${CI_REGISTRY_IMAGE:-}" ]] || [[ -z "${CI_COMMIT_TAG:-}" ]]; then
    echo "Error: CI_REGISTRY_IMAGE and CI_COMMIT_TAG must be set to resolve image references in docker-compose.yml"
    exit 1
  fi
  
  # Use envsubst if available (preferred), otherwise use sed
  if command -v envsubst >/dev/null 2>&1; then
    # Export vars for envsubst, then substitute only CI_REGISTRY_IMAGE and CI_COMMIT_TAG
    export CI_REGISTRY_IMAGE CI_COMMIT_TAG
    envsubst '${CI_REGISTRY_IMAGE} ${CI_COMMIT_TAG}' < dist/docker-compose.yml > dist/docker-compose.yml.tmp && mv dist/docker-compose.yml.tmp dist/docker-compose.yml
  else
    # Fallback to sed (less safe but works everywhere)
    sed -i.bak "s|\${CI_REGISTRY_IMAGE:-}|${CI_REGISTRY_IMAGE}|g" dist/docker-compose.yml
    sed -i.bak "s|\${CI_COMMIT_TAG:-latest}|${CI_COMMIT_TAG}|g" dist/docker-compose.yml
    rm -f dist/docker-compose.yml.bak
  fi
  
  echo "  Resolved CI_REGISTRY_IMAGE=${CI_REGISTRY_IMAGE} and CI_COMMIT_TAG=${CI_COMMIT_TAG} in docker-compose.yml from ${deploy_compose_file}"

  # Copy launch configs and scripts (if they exist in deploy/local)
  if [[ -d "deploy/local" ]]; then
    [[ -f "deploy/local/launch_pubsub.sh" ]] && cp deploy/local/launch_pubsub.sh dist/ || echo "Warning: launch_pubsub.sh not found (optional)"
    [[ -f "deploy/local/config.json" ]] && cp deploy/local/config.json dist/ || echo "Warning: config.json not found (optional)"
  else
    echo "Warning: deploy/local directory not found (launch scripts may be optional)"
  fi

  # 1.2) Decode and write sensitive files (Cloudflare certs, MongoDB keyfile) from base64 CI/CD variables
  # Variables are environment-scoped, so GitLab automatically provides the correct values based on the job's environment
  
  # Decode and write SSL certificate
  echo "  Decoding SSL certificate..."
  if [[ -z "${DEPLOY_SSL_CERT_BASE64:-}" ]]; then
    echo "Error: DEPLOY_SSL_CERT_BASE64 not set (must be configured as environment-scoped CI/CD variable)"
    exit 1
  fi
  echo "${DEPLOY_SSL_CERT_BASE64}" | base64 -d > dist/proxy/certs/cloudflare.cert.pem || {
    echo "Error: Failed to decode SSL certificate"
    exit 1
  }
  chmod 600 dist/proxy/certs/cloudflare.cert.pem
  
  # Decode and write SSL private key
  echo "  Decoding SSL private key..."
  if [[ -z "${DEPLOY_SSL_KEY_BASE64:-}" ]]; then
    echo "Error: DEPLOY_SSL_KEY_BASE64 not set (must be configured as environment-scoped CI/CD variable)"
    exit 1
  fi
  echo "${DEPLOY_SSL_KEY_BASE64}" | base64 -d > dist/proxy/certs/cloudflare.cert.key || {
    echo "Error: Failed to decode SSL private key"
    exit 1
  }
  chmod 600 dist/proxy/certs/cloudflare.cert.key
  
  # Decode and write MongoDB keyfile
  echo "  Decoding MongoDB keyfile..."
  if [[ -z "${DEPLOY_MONGODB_KEYFILE_BASE64:-}" ]]; then
    echo "Error: DEPLOY_MONGODB_KEYFILE_BASE64 not set (must be configured as environment-scoped CI/CD variable)"
    exit 1
  fi
  echo "${DEPLOY_MONGODB_KEYFILE_BASE64}" | base64 -d > dist/api/mdb/auth/security.keyfile || {
    echo "Error: Failed to decode MongoDB keyfile"
    exit 1
  }
  chmod 600 dist/api/mdb/auth/security.keyfile

  # 1.3) Copy environment files (mirrors application structure)
  # Note: .env files should already be generated and populated by GitLab CI stage
  # (via utilities/multi.gen_envs.sh and utilities/ci.apply_env_overrides.sh) before this script runs
  
  # Copy API service .env files
  local api_services=("core" "crypto" "session" "stream" "mdbin" "cdnin" "chat" "payin" "mdb" "cdn")
  for service in "${api_services[@]}"; do
    if [[ -f "api/${service}/.env" ]]; then
      cp "api/${service}/.env" "dist/api/${service}/.env" || {
        echo "Error: Failed to copy api/${service}/.env"
        exit 1
      }
      
      # Validate critical crypto node environment variables are populated
      if [[ "$service" == "crypto" ]]; then
        local crypto_env="dist/api/crypto/.env"
        if grep -q "^API_DATA_SALT=REPLACE" "$crypto_env" 2>/dev/null; then
          echo "Error: api/crypto/.env still contains REPLACE for API_DATA_SALT"
          echo "       Ensure ENV_API_DATA_SALT is set in GitLab CI/CD variables"
          exit 1
        fi
        if grep -q "^API_JWT_SECRET=REPLACE" "$crypto_env" 2>/dev/null; then
          echo "Error: api/crypto/.env still contains REPLACE for API_JWT_SECRET"
          echo "       Ensure ENV_API_JWT_SECRET is set in GitLab CI/CD variables"
          exit 1
        fi
        if grep -q "^API_MS_SECURE_KEY=REPLACE" "$crypto_env" 2>/dev/null; then
          echo "Error: api/crypto/.env still contains REPLACE for API_MS_SECURE_KEY"
          echo "       Ensure ENV_API_MS_SECURE_KEY is set in GitLab CI/CD variables"
          exit 1
        fi
        echo "✓ Validated crypto .env file (all REPLACE values populated)"
      fi
    else
      echo "Warning: api/${service}/.env not found (may be optional for some services)"
    fi
  done
  
  # Copy proxy .env file
  if [[ -f "proxy/.env" ]]; then
    cp "proxy/.env" "dist/proxy/.env" || {
      echo "Error: Failed to copy proxy/.env"
      exit 1
    }
  else
    echo "Warning: proxy/.env not found"
  fi
  
  # Copy client .env file
  if [[ -f "client/.env" ]]; then
    cp "client/.env" "dist/client/.env" || {
      echo "Error: Failed to copy client/.env"
      exit 1
    }
  else
    echo "Warning: client/.env not found"
  fi

  # 1.4) Create temporary registry credentials file (will be deleted after deployment)
  # These credentials come from GitLab CI/CD variables (DEPLOY_TOKEN_REGISTRY_USER, DEPLOY_TOKEN_REGISTRY_PASSWORD)
  # and are only used temporarily during deployment, then deleted for security
  mkdir -p dist/.deploy
  cat > dist/.deploy/registry.credentials <<EOF
export CI_REGISTRY="${CI_REGISTRY}"
export CI_REGISTRY_USER="${DEPLOY_TOKEN_REGISTRY_USER}"
export CI_REGISTRY_PASSWORD="${DEPLOY_TOKEN_REGISTRY_PASSWORD}"
export CI_REGISTRY_IMAGE="${CI_REGISTRY_IMAGE}"
EOF
  chmod 600 dist/.deploy/registry.credentials

  # 1.4.1) Compose/services env (server-side compose interpolation + deploy runtime)
  # This lives alongside registry credentials in dist/.deploy and is sourced by execute-deployment.sh.
  # Keep this minimal: only variables needed by docker compose file interpolation / healthchecks.
  if [[ -z "${ENV_API_MS_SECURE_KEY:-}" ]]; then
    echo "Error: ENV_API_MS_SECURE_KEY must be set (required for dist/.deploy/services.env)"
    exit 1
  fi
  cat > dist/.deploy/services.env <<EOF
export API_MS_SECURE_KEY="${ENV_API_MS_SECURE_KEY}"
EOF
  chmod 600 dist/.deploy/services.env

  echo "✓ Bundle files prepared"
}

# Step 2: Create tar archive
archive_bundle() {
  echo ""
  echo "Step 2: Creating tar archive..."
  tar -czf "${BUNDLE_NAME}" dist/
  echo "✓ Archive created: ${BUNDLE_NAME}"
}

# Setup SSH connection
setup_ssh() {
  SSH_KEY_FILE=$(mktemp)
  SSH_KNOWN_HOSTS_FILE=$(mktemp)
  trap 'rm -f "$SSH_KEY_FILE" "$SSH_KNOWN_HOSTS_FILE"' EXIT
  # Decode base64-encoded SSH private key
  echo "$DEPLOY_SSH_PRIVATE_KEY_BASE64_ENC" | base64 -d > "$SSH_KEY_FILE"
  chmod 600 "$SSH_KEY_FILE"
  printf '%s\n' "$DEPLOY_SSH_KNOWN_HOSTS" > "$SSH_KNOWN_HOSTS_FILE"
  chmod 600 "$SSH_KNOWN_HOSTS_FILE"
  # Ensure SSH_PORT has a valid value
  SSH_PORT="${SSH_PORT:-22}"
  SSH_OPTS=(
    -o StrictHostKeyChecking=yes
    -o UserKnownHostsFile="$SSH_KNOWN_HOSTS_FILE"
    -o LogLevel=ERROR
    -i "$SSH_KEY_FILE"
    -p "$SSH_PORT"
  )
  SSH_RSYNC_CMD=$(printf '%q ' ssh "${SSH_OPTS[@]}")
  SSH_RSYNC_CMD="${SSH_RSYNC_CMD% }"
}

# Function to execute remote command
remote_exec() {
  ssh "${SSH_OPTS[@]}" "${SSH_USER}@${SSH_HOST}" "$@"
}

# Step 4: Server readiness checks
check_server_readiness() {
  echo ""
  echo "Step 4: Checking server readiness..."

  # Check SSH connectivity
  echo "  Checking SSH connectivity..."
  if ! remote_exec "echo 'SSH connection successful'" > /dev/null 2>&1; then
    echo "Error: Cannot establish SSH connection to ${SSH_USER}@${SSH_HOST}:${SSH_PORT}"
    exit 1
  fi
  echo "  ✓ SSH connection established"

  # Detect OS
  echo "  Detecting operating system..."
  OS_INFO=$(remote_exec "cat /etc/os-release 2>/dev/null | grep -E '^ID=' | cut -d'=' -f2 | tr -d '\"' || echo 'unknown'")
  echo "  Detected OS: ${OS_INFO}"

  # Check and install Docker if needed
  echo "  Checking Docker installation..."
  local DOCKER_CMD_AVAIL=$(remote_exec "command -v docker > /dev/null 2>&1 && echo 'yes' || echo 'no'")
  local DOCKER_RUNNING=$(remote_exec "systemctl is-active --quiet docker 2>/dev/null && echo 'yes' || (pgrep -x dockerd > /dev/null 2>&1 && echo 'yes' || echo 'no')")
  
  if [[ "$DOCKER_CMD_AVAIL" != "yes" ]] || [[ "$DOCKER_RUNNING" != "yes" ]]; then
    # Check if Docker is installed but not running
    if [[ "$DOCKER_CMD_AVAIL" == "yes" ]] && [[ "$DOCKER_RUNNING" != "yes" ]]; then
      echo "  ⚠ Docker is installed but daemon is not running, attempting to start..."
      if remote_exec "sudo systemctl start docker 2>/dev/null || sudo service docker start 2>/dev/null"; then
        echo "  ✓ Docker daemon started"
        sleep 2
      else
        echo "  Error: Docker is installed but daemon cannot be started"
        exit 1
      fi
    else
      # Docker is not installed - install it
      echo "  Docker is not installed, installing Docker CE..."
      
      # Check OS version for Oracle Linux 9 / RHEL 9
      local OS_VERSION=$(remote_exec "cat /etc/os-release 2>/dev/null | grep -E '^VERSION_ID=' | cut -d'=' -f2 | tr -d '\"' | cut -d'.' -f1 || echo 'unknown'")
      
      if [[ "$OS_INFO" == "ol" ]] || [[ "$OS_INFO" == "oracle" ]] || [[ "$OS_INFO" == "rhel" ]]; then
        echo "  Detected Oracle Linux/RHEL (version: ${OS_VERSION}), installing Docker CE..."
        
        # Step 1: Update system packages
        echo "  Updating system packages..."
        remote_exec "sudo dnf -y update" || {
          echo "  ⚠ Warning: System update failed, continuing with Docker installation..."
        }
        
        # Step 2: Remove old Docker packages if they exist
        echo "  Removing old Docker packages..."
        remote_exec "sudo dnf remove -y docker docker-client docker-client-latest docker-common docker-latest docker-latest-logrotate docker-logrotate docker-engine podman runc 2>/dev/null || true"
        
        # Step 3: Install dnf-plugins-core
        echo "  Installing dnf-plugins-core..."
        remote_exec "sudo dnf -y install dnf-plugins-core" || {
          echo "  Error: Failed to install dnf-plugins-core"
          exit 1
        }
        
        # Step 4: Add Docker's official repository
        echo "  Adding Docker CE repository..."
        remote_exec "sudo dnf config-manager --add-repo https://download.docker.com/linux/rhel/docker-ce.repo" || {
          echo "  Error: Failed to add Docker CE repository"
          exit 1
        }
        
        # Step 5: Install Docker CE and plugins
        echo "  Installing Docker CE and plugins..."
        remote_exec "sudo dnf install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin" || {
          echo "  Error: Failed to install Docker CE"
          exit 1
        }
        
        # Step 6: Enable and start Docker service
        echo "  Enabling and starting Docker service..."
        remote_exec "sudo systemctl enable --now docker" || {
          echo "  Error: Failed to enable/start Docker service"
          exit 1
        }
        
        # Wait for Docker to be ready
        sleep 3
        
        # Verify installation
        local DOCKER_VERIFY=$(remote_exec "docker --version > /dev/null 2>&1 && echo 'yes' || echo 'no'")
        if [[ "$DOCKER_VERIFY" != "yes" ]]; then
          echo "  Error: Docker installation verification failed"
          exit 1
        fi
        
        echo "  ✓ Docker CE installed and started successfully"
      else
        echo "  Error: Automatic Docker installation is only supported for Oracle Linux 9 / RHEL 9"
        echo "  Detected OS: ${OS_INFO} (version: ${OS_VERSION})"
        echo "  Please install Docker manually and try again"
        exit 1
      fi
    fi
  else
    echo "  ✓ Docker is installed and running"
  fi

  # Verify docker command is available
  local DOCKER_CMD_FINAL=$(remote_exec "command -v docker > /dev/null 2>&1 && echo 'yes' || echo 'no'")
  if [[ "$DOCKER_CMD_FINAL" != "yes" ]]; then
    echo "  Error: docker command not found in PATH after installation"
    exit 1
  fi
  echo "  ✓ docker command verified"

  # Check docker compose availability (plugin only - modern standard)
  echo "  Checking docker compose (plugin)..."
  DOCKER_COMPOSE_CMD=""
  local COMPOSE_PLUGIN=$(remote_exec "docker compose version > /dev/null 2>&1 && echo 'yes' || echo 'no'")
  if [[ "$COMPOSE_PLUGIN" == "yes" ]]; then
    DOCKER_COMPOSE_CMD="docker compose"
    echo "  ✓ docker compose (plugin) available"
  else
    echo "  Error: docker compose plugin is required but not available"
    echo "  This should have been installed with Docker CE. Please check the installation."
    exit 1
  fi

  # Ensure /opt/configs/pubsub directory exists
  echo "  Checking configuration directory..."
  local CONFIG_DIR_EXISTS=$(remote_exec "test -d ${CONFIG_DIR} && echo 'yes' || echo 'no'")
  if [[ "$CONFIG_DIR_EXISTS" != "yes" ]]; then
    echo "  Creating configuration directory: ${CONFIG_DIR}"
    if ! remote_exec "sudo mkdir -p ${CONFIG_DIR} && sudo chown -R ${SSH_USER}:${SSH_USER} ${CONFIG_DIR}"; then
      echo "  Error: Failed to create configuration directory"
      exit 1
    fi
    echo "  ✓ Configuration directory created"
  else
    echo "  ✓ Configuration directory exists"
  fi

  # Ensure deploy directory exists
  echo "  Checking deploy directory..."
  local DEPLOY_DIR_EXISTS=$(remote_exec "test -d ${DEPLOY_REMOTE_PATH} && echo 'yes' || echo 'no'")
  if [[ "$DEPLOY_DIR_EXISTS" != "yes" ]]; then
    echo "  Creating deploy directory: ${DEPLOY_REMOTE_PATH}"
    if ! remote_exec "sudo mkdir -p ${DEPLOY_REMOTE_PATH} && sudo chown -R ${SSH_USER}:${SSH_USER} ${DEPLOY_REMOTE_PATH}"; then
      echo "  Error: Failed to create deploy directory"
      exit 1
    fi
    echo "  ✓ Deploy directory created"
  else
    echo "  ✓ Deploy directory exists"
  fi

  echo "✓ Server readiness checks completed"
}

# Step 3: Transmit to OCI compute instance
transmit_bundle() {
  echo ""
  echo "Step 3: Transmitting bundle to OCI server..."

  # Transfer bundle using rsync (better than scp for resume capability)
  # Quote SSH_OPTS to handle any spaces in paths
  rsync -avz -e "${SSH_RSYNC_CMD}" --progress "${BUNDLE_NAME}" "${SSH_USER}@${SSH_HOST}:${DEPLOY_REMOTE_PATH}/"

  echo "✓ Bundle transmitted successfully"
  
  # Step 4: Transmit deployment script and execute it
  echo ""
  echo "Step 4: Transmitting deployment script and executing deployment on OCI server..."
  
  local remote_bundle_path="${DEPLOY_REMOTE_PATH}/$(basename "${BUNDLE_NAME}")"
  local remote_script_path="${DEPLOY_REMOTE_PATH}/execute-deployment.sh"
  local bundle_filename=$(basename "${BUNDLE_NAME}")
  
  # Verify deployment script exists locally
  if [[ ! -f "cicd/external/execute-deployment.sh" ]]; then
    echo "Error: cicd/external/execute-deployment.sh not found"
    exit 1
  fi
  
  # Transmit deployment script to server (same directory as bundle)
  echo "  Transmitting deployment script..."
  rsync -avz -e "${SSH_RSYNC_CMD}" --progress "cicd/external/execute-deployment.sh" "${SSH_USER}@${SSH_HOST}:${remote_script_path}" || {
    echo "Error: Failed to transmit deployment script"
    exit 1
  }
  echo "  ✓ Deployment script transmitted"
  
  # Make script executable on remote server
  remote_exec "sudo chmod +x \"${remote_script_path}\"" || {
    echo "Error: Failed to make deployment script executable"
    exit 1
  }
  
  # Execute the deployment script remotely with bundle filename as argument
  # The script will extract the bundle from its own directory and proceed with deployment
  echo "  Executing deployment script..."
  remote_exec "source ~/.bashrc 2>/dev/null || true; bash \"${remote_script_path}\" \"${bundle_filename}\"" || {
    echo "Error: Failed to execute deployment script on remote server"
    echo "Bundle and script have been transmitted but deployment was not executed"
    echo "You may need to manually run the deployment script on the server"
    exit 1
  }
  
  echo "✓ Deployment executed successfully on remote server"

  # Cleanup local files
  rm -f "${BUNDLE_NAME}"
  rm -rf dist/

  echo ""
  echo "=========================================="
  echo "Deployment completed successfully"
  echo "=========================================="
  echo "Bundle: ${BUNDLE_NAME}"
  echo "Location: ${SSH_USER}@${SSH_HOST}:${DEPLOY_REMOTE_PATH}/"
  echo "Deployment script executed remotely"
  echo "=========================================="
}

# Main function
main() {
  # Parse command line arguments
  parse_args "$@"

  # Validate requirements
  validate_requirements

  # Validate tag name format
  validate_tag_name

  # Setup bundle name
  setup_bundle_name

  # Step 1: Create bundle
  create_bundle

  # Step 2: Archive bundle
  archive_bundle

  # Step 3: Setup SSH and check server readiness
  setup_ssh
  check_server_readiness

  # Step 4: Transmit bundle and execute deployment
  transmit_bundle
}

# Execute main function with all arguments
main "$@"


