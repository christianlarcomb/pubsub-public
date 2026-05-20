#!/bin/sh
# Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
# Created by: Christian Larcomb
# This file is part of PubSub and is licensed under the GNU AGPLv3.
# See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.
#
# Apply GitLab CI/CD variable overrides to generated .env files before builds.
# This script is intentionally minimal and explicit: only well-known keys are
# overridden, and only when the corresponding CI variable is present.

set -eu

# Repo root (this script lives in cicd/utilities/)
ROOT_DIR=$(cd -- "$(dirname -- "$0")"/../.. && pwd)

require_non_placeholder() {
  file="$1"
  key="$2"
  # Fail if KEY is missing OR still contains placeholder REPLACE or localhost
  if [ ! -f "$file" ]; then
    echo "Error: required env file missing: $file" >&2
    return 1
  fi
  if ! grep -q "^${key}=" "$file"; then
    echo "Error: ${file} missing required key: ${key}" >&2
    return 1
  fi
  if grep -q "^${key}=REPLACE$" "$file"; then
    echo "Error: ${file} has placeholder value for ${key} (still REPLACE)" >&2
    return 1
  fi
  if grep -q "^${key}=localhost$" "$file"; then
    echo "Error: ${file} has placeholder value for ${key} (still localhost)" >&2
    return 1
  fi
  return 0
}

update_var() {
  file="$1"
  key="$2"
  value="$3"

  if [ ! -f "$file" ] || [ -z "$value" ]; then
    return 0
  fi

  # Newlines break dotenv-style KEY=VALUE files and will corrupt the file.
  case "$value" in
    *"
"*)
      echo "Error: refusing to write multi-line value for $key into $file" >&2
      return 1
      ;;
  esac

  # Escape value for safe sed replacement.
  # - We use '|' as the sed delimiter, so escape '|' too.
  # - '&' expands to the matched text in sed replacement, so escape it.
  # - '\' is also significant in replacement.
  esc_value=$(printf '%s' "$value" | sed 's/[|&\\]/\\&/g')

  # Replace existing KEY=value or append if missing
  if grep -q "^$key=" "$file"; then
    # POSIX-compatible in-place edit
    sed -i "s|^$key=.*|$key=$esc_value|" "$file"
  else
    printf '\n%s=%s\n' "$key" "$value" >> "$file"
  fi
}

CORE_ENV="$ROOT_DIR/api/core/.env"
CLIENT_ENV="$ROOT_DIR/client/.env"
PAYIN_ENV="$ROOT_DIR/api/payin/.env"
MDB_ENV="$ROOT_DIR/api/mdb/.env"
MDBIN_ENV="$ROOT_DIR/api/mdbin/.env"
CRYPTO_ENV="$ROOT_DIR/api/crypto/.env"
SESSION_ENV="$ROOT_DIR/api/session/.env"
CHAT_ENV="$ROOT_DIR/api/chat/.env"
STREAM_ENV="$ROOT_DIR/api/stream/.env"
CDN_ENV="$ROOT_DIR/api/cdn/.env"
CDNIN_ENV="$ROOT_DIR/api/cdnin/.env"

PUBLIC_APP_HOST="${ENV_APP_PUBLIC_HOST:-}"
if [ -z "$PUBLIC_APP_HOST" ] && [ "${ENV_API_NODE_ENV:-}" = "release" ]; then
  PUBLIC_APP_HOST="pubsubapp.com"
fi
PRIVATE_APP_HOST="${ENV_APP_PRIVATE_HOST:-}"

ALL_APP_ORIGINS=""
if [ -n "$PUBLIC_APP_HOST" ]; then
  ALL_APP_ORIGINS="https://${PUBLIC_APP_HOST}"
fi
if [ -n "$PRIVATE_APP_HOST" ] && [ "$PRIVATE_APP_HOST" != "$PUBLIC_APP_HOST" ]; then
  if [ -n "$ALL_APP_ORIGINS" ]; then
    ALL_APP_ORIGINS="${ALL_APP_ORIGINS},https://${PRIVATE_APP_HOST}"
  else
    ALL_APP_ORIGINS="https://${PRIVATE_APP_HOST}"
  fi
fi

apply_browser_origin_allowlist() {
  if [ -z "$ALL_APP_ORIGINS" ]; then
    return 0
  fi

  for file in "$@"; do
    update_var "$file" "CORS_ORIGINS" "$ALL_APP_ORIGINS"
  done
}

apply_browser_origin_allowlist \
  "$CORE_ENV" \
  "$MDBIN_ENV" \
  "$CRYPTO_ENV" \
  "$SESSION_ENV" \
  "$CHAT_ENV" \
  "$STREAM_ENV" \
  "$CDNIN_ENV"

# --- Core node secrets & external integrations ---
if [ -f "$CORE_ENV" ]; then
  # NODE_ENV (set for all API nodes)
  if [ -n "${ENV_API_NODE_ENV:-}" ]; then
    update_var "$CORE_ENV" "NODE_ENV" "$ENV_API_NODE_ENV"
  fi

  # Force test-only bypasses off in this release-only override script.
  update_var "$CORE_ENV" "API_PLAYWRIGHT_MODE" "false"

  # Logging: reduce bloat for pre-prod/prod (healthcheck + misc system info are now mostly DBG).
  if [ "${ENV_API_NODE_ENV:-}" = "release" ]; then
    update_var "$CORE_ENV" "LOG_LEVEL" "WARN,ERR"
  elif [ "${ENV_API_NODE_ENV:-}" = "release-candidate" ]; then
    update_var "$CORE_ENV" "LOG_LEVEL" "INFO,WARN,ERR"
  fi

  # Shared MS secure key (between nodes)
  if [ -n "${ENV_API_MS_SECURE_KEY:-}" ]; then
    update_var "$CORE_ENV" "API_MS_SECURE_KEY" "$ENV_API_MS_SECURE_KEY"
  fi
  # Optional comma-separated CIDR allowlist copied into node env files.
  # Example: ENV_API_TRUSTED_INTERNAL_CIDRS="10.0.0.0/16,127.0.0.1/32"
  # Leave unset/blank to keep the default private-range allowlist.
  if [ -n "${ENV_API_TRUSTED_INTERNAL_CIDRS:-}" ]; then
    update_var "$CORE_ENV" "API_TRUSTED_INTERNAL_CIDRS" "$ENV_API_TRUSTED_INTERNAL_CIDRS"
  fi

  # Invite-only mode flag
  if [ -n "${ENV_API_INVITE_ONLY_MODE:-}" ]; then
    update_var "$CORE_ENV" "INVITE_ONLY_MODE" "$ENV_API_INVITE_ONLY_MODE"
  fi

  # hCaptcha backend secret (site key comes from client request headers)
  if [ -n "${ENV_API_HCAPTCHA_SECRET:-}" ]; then
    update_var "$CORE_ENV" "API_HCAPTCHA_SECRET" "$ENV_API_HCAPTCHA_SECRET"
  fi

  # Microsoft Entra / Graph (email) credentials
  if [ -n "${ENV_API_ENTRA_TENANT_ID:-}" ]; then
    update_var "$CORE_ENV" "API_ENTRA_TENANT_ID" "$ENV_API_ENTRA_TENANT_ID"
  fi

  if [ -n "${ENV_API_ENTRA_CLIENT_ID:-}" ]; then
    update_var "$CORE_ENV" "API_ENTRA_CLIENT_ID" "$ENV_API_ENTRA_CLIENT_ID"
  fi

  if [ -n "${ENV_API_ENTRA_CLIENT_SECRET:-}" ]; then
    update_var "$CORE_ENV" "API_ENTRA_CLIENT_SECRET" "$ENV_API_ENTRA_CLIENT_SECRET"
  fi

  # Email sender addresses
  if [ -n "${ENV_API_MAIL_SENDER_SECURITY:-}" ]; then
    update_var "$CORE_ENV" "API_MAIL_SENDER_SECURITY" "$ENV_API_MAIL_SENDER_SECURITY"
  fi

  if [ -n "${ENV_API_MAIL_SENDER_NOTIFICATIONS:-}" ]; then
    update_var "$CORE_ENV" "API_MAIL_SENDER_NOTIFICATIONS" "$ENV_API_MAIL_SENDER_NOTIFICATIONS"
  fi

  # Organization info (for email footers)
  if [ -n "${ENV_ORG_NAME:-}" ]; then
    update_var "$CORE_ENV" "ORG_NAME" "$ENV_ORG_NAME"
  fi

  if [ -n "${ENV_ORG_SECURITY_TEAM_NAME:-}" ]; then
    update_var "$CORE_ENV" "ORG_SECURITY_TEAM_NAME" "$ENV_ORG_SECURITY_TEAM_NAME"
  fi
fi

# --- MDBIN node: hashing, JWT, DB auth, limits ---
if [ -f "$MDBIN_ENV" ]; then
  # NODE_ENV (set for all API nodes)
  if [ -n "${ENV_API_NODE_ENV:-}" ]; then
    update_var "$MDBIN_ENV" "NODE_ENV" "$ENV_API_NODE_ENV"
  fi

  # Force test-only bypasses off in this release-only override script.
  update_var "$MDBIN_ENV" "API_PLAYWRIGHT_MODE" "false"

  # Logging: reduce bloat for pre-prod/prod (healthcheck + misc system info are now mostly DBG).
  if [ "${ENV_API_NODE_ENV:-}" = "release" ]; then
    update_var "$MDBIN_ENV" "LOG_LEVEL" "WARN,ERR"
  elif [ "${ENV_API_NODE_ENV:-}" = "release-candidate" ]; then
    update_var "$MDBIN_ENV" "LOG_LEVEL" "INFO,WARN,ERR"
  fi

  if [ -n "${ENV_API_DATA_SALT:-}" ]; then
    update_var "$MDBIN_ENV" "API_DATA_SALT" "$ENV_API_DATA_SALT"
  fi

  if [ -n "${ENV_API_JWT_SECRET:-}" ]; then
    update_var "$MDBIN_ENV" "API_JWT_SECRET" "$ENV_API_JWT_SECRET"
  fi

  if [ -n "${ENV_API_MS_SECURE_KEY:-}" ]; then
    update_var "$MDBIN_ENV" "API_MS_SECURE_KEY" "$ENV_API_MS_SECURE_KEY"
  fi
  if [ -n "${ENV_API_TRUSTED_INTERNAL_CIDRS:-}" ]; then
    update_var "$MDBIN_ENV" "API_TRUSTED_INTERNAL_CIDRS" "$ENV_API_TRUSTED_INTERNAL_CIDRS"
  fi

  if [ -n "${ENV_API_MDB_USER_LIMIT:-}" ]; then
    update_var "$MDBIN_ENV" "API_MDB_USER_LIMIT" "$ENV_API_MDB_USER_LIMIT"
  fi

  if [ -n "${ENV_API_MDB_USR_AND_PASS:-}" ]; then
    update_var "$MDBIN_ENV" "API_MDB_USR_AND_PASS" "$ENV_API_MDB_USR_AND_PASS"
  fi
fi

# --- Crypto node: hashing & JWT secrets ---
if [ -f "$CRYPTO_ENV" ]; then
  # NODE_ENV (set for all API nodes)
  if [ -n "${ENV_API_NODE_ENV:-}" ]; then
    update_var "$CRYPTO_ENV" "NODE_ENV" "$ENV_API_NODE_ENV"
  fi

  # Logging: reduce bloat for pre-prod/prod (healthcheck + misc system info are now mostly DBG).
  if [ "${ENV_API_NODE_ENV:-}" = "release" ]; then
    update_var "$CRYPTO_ENV" "LOG_LEVEL" "WARN,ERR"
  elif [ "${ENV_API_NODE_ENV:-}" = "release-candidate" ]; then
    update_var "$CRYPTO_ENV" "LOG_LEVEL" "INFO,WARN,ERR"
  fi

  if [ -n "${ENV_API_DATA_SALT:-}" ]; then
    update_var "$CRYPTO_ENV" "API_DATA_SALT" "$ENV_API_DATA_SALT"
  else
    echo "Warning: ENV_API_DATA_SALT not set, API_DATA_SALT will remain as REPLACE" >&2
  fi

  if [ -n "${ENV_API_JWT_SECRET:-}" ]; then
    update_var "$CRYPTO_ENV" "API_JWT_SECRET" "$ENV_API_JWT_SECRET"
  else
    echo "Warning: ENV_API_JWT_SECRET not set, API_JWT_SECRET will remain as REPLACE" >&2
  fi

  # Bcrypt cost (if used by this node)
  if [ -n "${ENV_API_SALT_ROUNDS:-}" ]; then
    update_var "$CRYPTO_ENV" "API_SALT_ROUNDS" "$ENV_API_SALT_ROUNDS"
  fi
  if [ -n "${ENV_API_CRYPTO_BODY_LIMIT:-}" ]; then
    update_var "$CRYPTO_ENV" "API_CRYPTO_BODY_LIMIT" "$ENV_API_CRYPTO_BODY_LIMIT"
  fi
  if [ -n "${ENV_API_CRYPTO_MAX_ARRAY_ITEMS:-}" ]; then
    update_var "$CRYPTO_ENV" "API_CRYPTO_MAX_ARRAY_ITEMS" "$ENV_API_CRYPTO_MAX_ARRAY_ITEMS"
  fi
  if [ -n "${ENV_API_CRYPTO_MAX_ITEM_CHARS:-}" ]; then
    update_var "$CRYPTO_ENV" "API_CRYPTO_MAX_ITEM_CHARS" "$ENV_API_CRYPTO_MAX_ITEM_CHARS"
  fi
  if [ -n "${ENV_API_CRYPTO_BCRYPT_MAX_ARRAY_ITEMS:-}" ]; then
    update_var "$CRYPTO_ENV" "API_CRYPTO_BCRYPT_MAX_ARRAY_ITEMS" "$ENV_API_CRYPTO_BCRYPT_MAX_ARRAY_ITEMS"
  fi
  if [ -n "${ENV_API_CRYPTO_BCRYPT_MAX_ITEM_CHARS:-}" ]; then
    update_var "$CRYPTO_ENV" "API_CRYPTO_BCRYPT_MAX_ITEM_CHARS" "$ENV_API_CRYPTO_BCRYPT_MAX_ITEM_CHARS"
  fi
  if [ -n "${ENV_API_CRYPTO_ACCESS_KEYS_MAX_AMOUNT:-}" ]; then
    update_var "$CRYPTO_ENV" "API_CRYPTO_ACCESS_KEYS_MAX_AMOUNT" "$ENV_API_CRYPTO_ACCESS_KEYS_MAX_AMOUNT"
  fi

  if [ -n "${ENV_API_MS_SECURE_KEY:-}" ]; then
    update_var "$CRYPTO_ENV" "API_MS_SECURE_KEY" "$ENV_API_MS_SECURE_KEY"
  else
    echo "Warning: ENV_API_MS_SECURE_KEY not set, API_MS_SECURE_KEY will remain as REPLACE" >&2
  fi
  if [ -n "${ENV_API_TRUSTED_INTERNAL_CIDRS:-}" ]; then
    update_var "$CRYPTO_ENV" "API_TRUSTED_INTERNAL_CIDRS" "$ENV_API_TRUSTED_INTERNAL_CIDRS"
  fi
fi

# --- MDB node: DB users and static user passwords ---
if [ -f "$MDB_ENV" ]; then
  # NODE_ENV (set for all API nodes)
  if [ -n "${ENV_API_NODE_ENV:-}" ]; then
    update_var "$MDB_ENV" "NODE_ENV" "$ENV_API_NODE_ENV"
  fi

  # Prevent Playwright E2E seed data in this release-only override script.
  update_var "$MDB_ENV" "API_PLAYWRIGHT_MODE" "false"

  # Crypto configuration (needed for build-time encryption)
  if [ -n "${ENV_API_DATA_SALT:-}" ]; then
    update_var "$MDB_ENV" "API_DATA_SALT" "$ENV_API_DATA_SALT"
  fi

  if [ -n "${ENV_API_SALT_ROUNDS:-}" ]; then
    update_var "$MDB_ENV" "API_SALT_ROUNDS" "$ENV_API_SALT_ROUNDS"
  fi

  # Database admin passwords
  if [ -n "${ENV_API_DB_ADMIN_PASS:-}" ]; then
    update_var "$MDB_ENV" "DB_ADMIN_PASS" "$ENV_API_DB_ADMIN_PASS"
  fi

  if [ -n "${ENV_API_DB_APPACCESS_PASS:-}" ]; then
    update_var "$MDB_ENV" "DB_APPACCESS_PASS" "$ENV_API_DB_APPACCESS_PASS"
  fi

  # Static user passwords (plain text - will be encrypted at build time)
  if [ -n "${ENV_API_USER_ROOT_PASS:-}" ]; then
    update_var "$MDB_ENV" "USER_ROOT_PASS" "$ENV_API_USER_ROOT_PASS"
  fi

  if [ -n "${ENV_API_USER_MOD_PASS:-}" ]; then
    update_var "$MDB_ENV" "USER_MOD_PASS" "$ENV_API_USER_MOD_PASS"
  fi

  if [ -n "${ENV_API_USER_DEFAULT_PASS:-}" ]; then
    update_var "$MDB_ENV" "USER_DEFAULT_PASS" "$ENV_API_USER_DEFAULT_PASS"
  fi

  if [ -n "${ENV_API_USER_BANNED_PASS:-}" ]; then
    update_var "$MDB_ENV" "USER_BANNED_PASS" "$ENV_API_USER_BANNED_PASS"
  fi
fi

# --- PayIn node: Stripe configuration ---
if [ -f "$PAYIN_ENV" ]; then
  # NODE_ENV (set for all API nodes)
  if [ -n "${ENV_API_NODE_ENV:-}" ]; then
    update_var "$PAYIN_ENV" "NODE_ENV" "$ENV_API_NODE_ENV"
  fi

  # Logging: reduce bloat for pre-prod/prod (healthcheck + misc system info are now mostly DBG).
  if [ "${ENV_API_NODE_ENV:-}" = "release" ]; then
    update_var "$PAYIN_ENV" "LOG_LEVEL" "WARN,ERR"
  elif [ "${ENV_API_NODE_ENV:-}" = "release-candidate" ]; then
    update_var "$PAYIN_ENV" "LOG_LEVEL" "INFO,WARN,ERR"
  fi

  if [ -n "${ENV_API_MS_SECURE_KEY:-}" ]; then
    update_var "$PAYIN_ENV" "API_MS_SECURE_KEY" "$ENV_API_MS_SECURE_KEY"
  fi
  if [ -n "${ENV_API_TRUSTED_INTERNAL_CIDRS:-}" ]; then
    update_var "$PAYIN_ENV" "API_TRUSTED_INTERNAL_CIDRS" "$ENV_API_TRUSTED_INTERNAL_CIDRS"
  fi

  if [ -n "${ENV_API_STRIPE_SECRET_KEY:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_SECRET_KEY" "$ENV_API_STRIPE_SECRET_KEY"
  fi

  if [ -n "${ENV_API_STRIPE_WEBHOOK_SECRET:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_WEBHOOK_SECRET" "$ENV_API_STRIPE_WEBHOOK_SECRET"
  fi

  if [ -n "${ENV_API_STRIPE_WEBHOOK_ENDPOINT_RNDM_STR:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_WEBHOOK_ENDPOINT_RNDM_STR" "$ENV_API_STRIPE_WEBHOOK_ENDPOINT_RNDM_STR"
  fi

  if [ -n "${ENV_API_STRIPE_REDIRECT_URL:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_REDIRECT_URL" "$ENV_API_STRIPE_REDIRECT_URL"
  fi

  # Stripe price IDs (explicit). Prefer the ENV_API_STRIPE_PRICE_ID_* variables.
  if [ -n "${ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_F:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_BIT_BUNDLE_F" "$ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_F"
  fi
  if [ -n "${ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_R:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_BIT_BUNDLE_R" "$ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_R"
  fi
  if [ -n "${ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_E1:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_BIT_BUNDLE_E1" "$ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_E1"
  fi
  if [ -n "${ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_E2:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_BIT_BUNDLE_E2" "$ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_E2"
  fi
  if [ -n "${ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_D:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_BIT_BUNDLE_D" "$ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_D"
  fi
  if [ -n "${ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_O:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_BIT_BUNDLE_O" "$ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_O"
  fi
  if [ -n "${ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_M:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_BIT_BUNDLE_M" "$ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_M"
  fi

  if [ -n "${ENV_API_STRIPE_PRICE_ID_TIER_1_SUBS:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_TIER_1_SUBS" "$ENV_API_STRIPE_PRICE_ID_TIER_1_SUBS"
  fi
  if [ -n "${ENV_API_STRIPE_PRICE_ID_TIER_1_GIFT:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_TIER_1_GIFT" "$ENV_API_STRIPE_PRICE_ID_TIER_1_GIFT"
  fi

  if [ -n "${ENV_API_STRIPE_PRICE_ID_TIER_2_SUBS:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_TIER_2_SUBS" "$ENV_API_STRIPE_PRICE_ID_TIER_2_SUBS"
  fi
  if [ -n "${ENV_API_STRIPE_PRICE_ID_TIER_2_SUBS_ADS:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_TIER_2_SUBS_ADS" "$ENV_API_STRIPE_PRICE_ID_TIER_2_SUBS_ADS"
  fi
  if [ -n "${ENV_API_STRIPE_PRICE_ID_TIER_2_GIFT:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_TIER_2_GIFT" "$ENV_API_STRIPE_PRICE_ID_TIER_2_GIFT"
  fi

  if [ -n "${ENV_API_STRIPE_PRICE_ID_TIER_3_SUBS:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_TIER_3_SUBS" "$ENV_API_STRIPE_PRICE_ID_TIER_3_SUBS"
  fi
  if [ -n "${ENV_API_STRIPE_PRICE_ID_TIER_3_SUBS_ADS:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_TIER_3_SUBS_ADS" "$ENV_API_STRIPE_PRICE_ID_TIER_3_SUBS_ADS"
  fi
  if [ -n "${ENV_API_STRIPE_PRICE_ID_TIER_3_GIFT:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_TIER_3_GIFT" "$ENV_API_STRIPE_PRICE_ID_TIER_3_GIFT"
  fi

  if [ -n "${ENV_API_STRIPE_PRICE_ID_TIER_4_SUBS:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_TIER_4_SUBS" "$ENV_API_STRIPE_PRICE_ID_TIER_4_SUBS"
  fi
  if [ -n "${ENV_API_STRIPE_PRICE_ID_TIER_4_SUBS_ADS:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_TIER_4_SUBS_ADS" "$ENV_API_STRIPE_PRICE_ID_TIER_4_SUBS_ADS"
  fi
  if [ -n "${ENV_API_STRIPE_PRICE_ID_TIER_4_GIFT:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_TIER_4_GIFT" "$ENV_API_STRIPE_PRICE_ID_TIER_4_GIFT"
  fi

  if [ -n "${ENV_API_STRIPE_PRICE_ID_TIER_5_SUBS:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_TIER_5_SUBS" "$ENV_API_STRIPE_PRICE_ID_TIER_5_SUBS"
  fi
  if [ -n "${ENV_API_STRIPE_PRICE_ID_TIER_5_SUBS_ADS:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_TIER_5_SUBS_ADS" "$ENV_API_STRIPE_PRICE_ID_TIER_5_SUBS_ADS"
  fi
  if [ -n "${ENV_API_STRIPE_PRICE_ID_TIER_5_GIFT:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_TIER_5_GIFT" "$ENV_API_STRIPE_PRICE_ID_TIER_5_GIFT"
  fi

  if [ -n "${ENV_API_STRIPE_PRICE_ID_TIER_6_SUBS:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_TIER_6_SUBS" "$ENV_API_STRIPE_PRICE_ID_TIER_6_SUBS"
  fi
  if [ -n "${ENV_API_STRIPE_PRICE_ID_TIER_6_SUBS_ADS:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_TIER_6_SUBS_ADS" "$ENV_API_STRIPE_PRICE_ID_TIER_6_SUBS_ADS"
  fi
  if [ -n "${ENV_API_STRIPE_PRICE_ID_TIER_6_GIFT:-}" ]; then
    update_var "$PAYIN_ENV" "API_STRIPE_PRICE_ID_TIER_6_GIFT" "$ENV_API_STRIPE_PRICE_ID_TIER_6_GIFT"
  fi
fi

# --- Session node: NCMEC reporting ---
if [ -f "$SESSION_ENV" ]; then
  # NODE_ENV (set for all API nodes)
  if [ -n "${ENV_API_NODE_ENV:-}" ]; then
    update_var "$SESSION_ENV" "NODE_ENV" "$ENV_API_NODE_ENV"
  fi

  # Logging: reduce bloat for pre-prod/prod (healthcheck + misc system info are now mostly DBG).
  if [ "${ENV_API_NODE_ENV:-}" = "release" ]; then
    update_var "$SESSION_ENV" "LOG_LEVEL" "WARN,ERR"
  elif [ "${ENV_API_NODE_ENV:-}" = "release-candidate" ]; then
    update_var "$SESSION_ENV" "LOG_LEVEL" "INFO,WARN,ERR"
  fi

  # Shared MS secure key (between nodes)
  if [ -n "${ENV_API_MS_SECURE_KEY:-}" ]; then
    update_var "$SESSION_ENV" "API_MS_SECURE_KEY" "$ENV_API_MS_SECURE_KEY"
  fi
  if [ -n "${ENV_API_TRUSTED_INTERNAL_CIDRS:-}" ]; then
    update_var "$SESSION_ENV" "API_TRUSTED_INTERNAL_CIDRS" "$ENV_API_TRUSTED_INTERNAL_CIDRS"
  fi

  if [ -n "${ENV_NCMEC_COMPANY_CONTACT_EMAIL:-}" ]; then
    update_var "$SESSION_ENV" "NCMEC_COMPANY_CONTACT_EMAIL" "$ENV_NCMEC_COMPANY_CONTACT_EMAIL"
  fi

  if [ -n "${ENV_NCMEC_USER:-}" ]; then
    update_var "$SESSION_ENV" "NCMEC_USER" "$ENV_NCMEC_USER"
  fi

  if [ -n "${ENV_NCMEC_PASS:-}" ]; then
    update_var "$SESSION_ENV" "NCMEC_PASS" "$ENV_NCMEC_PASS"
  fi

  if [ -n "${ENV_NCMEC_BASE:-}" ]; then
    update_var "$SESSION_ENV" "NCMEC_BASE" "$ENV_NCMEC_BASE"
  fi
fi

# --- Chat node ---
if [ -f "$CHAT_ENV" ]; then
  # NODE_ENV (set for all API nodes)
  if [ -n "${ENV_API_NODE_ENV:-}" ]; then
    update_var "$CHAT_ENV" "NODE_ENV" "$ENV_API_NODE_ENV"
  fi

  # Logging: reduce bloat for pre-prod/prod (healthcheck + misc system info are now mostly DBG).
  if [ "${ENV_API_NODE_ENV:-}" = "release" ]; then
    update_var "$CHAT_ENV" "LOG_LEVEL" "WARN,ERR"
  elif [ "${ENV_API_NODE_ENV:-}" = "release-candidate" ]; then
    update_var "$CHAT_ENV" "LOG_LEVEL" "INFO,WARN,ERR"
  fi

  # Shared MS secure key (between nodes)
  if [ -n "${ENV_API_MS_SECURE_KEY:-}" ]; then
    update_var "$CHAT_ENV" "API_MS_SECURE_KEY" "$ENV_API_MS_SECURE_KEY"
  fi
  if [ -n "${ENV_API_TRUSTED_INTERNAL_CIDRS:-}" ]; then
    update_var "$CHAT_ENV" "API_TRUSTED_INTERNAL_CIDRS" "$ENV_API_TRUSTED_INTERNAL_CIDRS"
  fi
fi

# --- Stream node ---
if [ -f "$STREAM_ENV" ]; then
  # NODE_ENV (set for all API nodes)
  if [ -n "${ENV_API_NODE_ENV:-}" ]; then
    update_var "$STREAM_ENV" "NODE_ENV" "$ENV_API_NODE_ENV"
  fi

  # Logging: reduce bloat for pre-prod/prod (healthcheck + misc system info are now mostly DBG).
  if [ "${ENV_API_NODE_ENV:-}" = "release" ]; then
    update_var "$STREAM_ENV" "LOG_LEVEL" "WARN,ERR"
  elif [ "${ENV_API_NODE_ENV:-}" = "release-candidate" ]; then
    update_var "$STREAM_ENV" "LOG_LEVEL" "INFO,WARN,ERR"
  fi

  # Shared MS secure key (between nodes)
  if [ -n "${ENV_API_MS_SECURE_KEY:-}" ]; then
    update_var "$STREAM_ENV" "API_MS_SECURE_KEY" "$ENV_API_MS_SECURE_KEY"
  fi
  if [ -n "${ENV_API_TRUSTED_INTERNAL_CIDRS:-}" ]; then
    update_var "$STREAM_ENV" "API_TRUSTED_INTERNAL_CIDRS" "$ENV_API_TRUSTED_INTERNAL_CIDRS"
  fi

  # SFU_ANNOUNCED_IP (WebRTC/mediasoup announced IP for client connections)
  if [ -n "${ENV_API_SFU_ANNOUNCED_IP:-}" ]; then
    update_var "$STREAM_ENV" "SFU_ANNOUNCED_IP" "$ENV_API_SFU_ANNOUNCED_IP"
  fi
fi

# --- CDN node ---
if [ -f "$CDN_ENV" ]; then
  # NODE_ENV (set for all API nodes)
  if [ -n "${ENV_API_NODE_ENV:-}" ]; then
    update_var "$CDN_ENV" "NODE_ENV" "$ENV_API_NODE_ENV"
  fi

  # Logging: reduce bloat for pre-prod/prod (healthcheck + misc system info are now mostly DBG).
  if [ "${ENV_API_NODE_ENV:-}" = "release" ]; then
    update_var "$CDN_ENV" "LOG_LEVEL" "WARN,ERR"
  elif [ "${ENV_API_NODE_ENV:-}" = "release-candidate" ]; then
    update_var "$CDN_ENV" "LOG_LEVEL" "INFO,WARN,ERR"
  fi

  # Shared MS secure key (between nodes) - used by core/clients for internal auth headers
  if [ -n "${ENV_API_MS_SECURE_KEY:-}" ]; then
    update_var "$CDN_ENV" "API_MS_SECURE_KEY" "$ENV_API_MS_SECURE_KEY"
  fi
  if [ -n "${ENV_API_TRUSTED_INTERNAL_CIDRS:-}" ]; then
    update_var "$CDN_ENV" "API_TRUSTED_INTERNAL_CIDRS" "$ENV_API_TRUSTED_INTERNAL_CIDRS"
  fi

  # Hashing / pseudonymization salt (used by CDN access-log analytics)
  if [ -n "${ENV_API_DATA_SALT:-}" ]; then
    update_var "$CDN_ENV" "API_DATA_SALT" "$ENV_API_DATA_SALT"
  fi
fi

# --- CDNIN node ---
if [ -f "$CDNIN_ENV" ]; then
  # NODE_ENV (set for all API nodes)
  if [ -n "${ENV_API_NODE_ENV:-}" ]; then
    update_var "$CDNIN_ENV" "NODE_ENV" "$ENV_API_NODE_ENV"
  fi

  # Logging: reduce bloat for pre-prod/prod (healthcheck + misc system info are now mostly DBG).
  if [ "${ENV_API_NODE_ENV:-}" = "release" ]; then
    update_var "$CDNIN_ENV" "LOG_LEVEL" "WARN,ERR"
  elif [ "${ENV_API_NODE_ENV:-}" = "release-candidate" ]; then
    update_var "$CDNIN_ENV" "LOG_LEVEL" "INFO,WARN,ERR"
  fi

  # Shared MS secure key (between nodes)
  if [ -n "${ENV_API_MS_SECURE_KEY:-}" ]; then
    update_var "$CDNIN_ENV" "API_MS_SECURE_KEY" "$ENV_API_MS_SECURE_KEY"
  fi
  if [ -n "${ENV_API_TRUSTED_INTERNAL_CIDRS:-}" ]; then
    update_var "$CDNIN_ENV" "API_TRUSTED_INTERNAL_CIDRS" "$ENV_API_TRUSTED_INTERNAL_CIDRS"
  fi
fi

# --- Client-side public keys ---
if [ -f "$CLIENT_ENV" ]; then
  # hCaptcha site key exposed to the browser
  if [ -n "${ENV_REACT_APP_HCAPTCHA_SITE_KEY:-}" ]; then
    update_var "$CLIENT_ENV" "REACT_APP_HCAPTCHA_SITE_KEY" "$ENV_REACT_APP_HCAPTCHA_SITE_KEY"
  fi

  # Modes
  update_var "$CLIENT_ENV" "REACT_APP_CLIENT_MODE" "LIVE"
  update_var "$CLIENT_ENV" "REACT_APP_DATA_MODE" "LIVE"
  update_var "$CLIENT_ENV" "REACT_APP_PLAYWRIGHT_MODE" "false"
  # Pipeline can trigger invite-only mode
  if [ -n "${ENV_REACT_APP_INVITE_ONLY_MODE:-}" ]; then
    update_var "$CLIENT_ENV" "REACT_APP_INVITE_ONLY_MODE" "$ENV_REACT_APP_INVITE_ONLY_MODE"
  fi
  
  # Logging: reduce bloat for pre-prod/prod (healthcheck + misc system info are now mostly DBG).
  if [ "${ENV_API_NODE_ENV:-}" = "release" ]; then
    update_var "$CLIENT_ENV" "REACT_APP_LOG_LEVEL" "WARN,ERR"
  elif [ "${ENV_API_NODE_ENV:-}" = "release-candidate" ]; then
    update_var "$CLIENT_ENV" "REACT_APP_LOG_LEVEL" "INFO,WARN,ERR"
  fi

  # Protocols
  update_var "$CLIENT_ENV" "REACT_APP_API_PROTO" "https"
  update_var "$CLIENT_ENV" "REACT_APP_SOCKET_PROTO" "wss"
  update_var "$CLIENT_ENV" "REACT_APP_ORG_NAME" "${ENV_ORG_NAME:-PubSub Global Inc.}"

  # Trusted client hosts + private service ports.
  # Keep these explicit in CI so the built client always knows both trusted access paths.
  update_var "$CLIENT_ENV" "REACT_APP_PUBLIC_HOST" "${ENV_APP_PUBLIC_HOST:-pubsubapp.com}"
  update_var "$CLIENT_ENV" "REACT_APP_PRIVATE_HOST" "${ENV_APP_PRIVATE_HOST:-gm-island.pubsubapp.com}"

  update_var "$CLIENT_ENV" "REACT_APP_API_CORE_PORT" "43001"
  update_var "$CLIENT_ENV" "REACT_APP_API_STREAM_PORT" "43011"
  update_var "$CLIENT_ENV" "REACT_APP_API_SESSION_PORT" "43051"
  update_var "$CLIENT_ENV" "REACT_APP_API_CHAT_PORT" "43061"
  update_var "$CLIENT_ENV" "REACT_APP_API_CDN_PORT" "43091"
fi

# ---- Preventing defaults in production ----

# Core/shared
require_non_placeholder "$CORE_ENV" "API_MS_SECURE_KEY"

# Crypto secrets
require_non_placeholder "$CRYPTO_ENV" "API_MS_SECURE_KEY"
require_non_placeholder "$CRYPTO_ENV" "API_DATA_SALT"
require_non_placeholder "$CRYPTO_ENV" "API_JWT_SECRET"

# MDBIN secrets
require_non_placeholder "$MDBIN_ENV" "API_MS_SECURE_KEY"
require_non_placeholder "$MDBIN_ENV" "API_DATA_SALT"
require_non_placeholder "$MDBIN_ENV" "API_JWT_SECRET"
require_non_placeholder "$MDBIN_ENV" "API_MDB_USR_AND_PASS"

# PayIn secrets
require_non_placeholder "$PAYIN_ENV" "API_MS_SECURE_KEY"
require_non_placeholder "$PAYIN_ENV" "API_STRIPE_SECRET_KEY"
require_non_placeholder "$PAYIN_ENV" "API_STRIPE_WEBHOOK_SECRET"

# Session secrets
require_non_placeholder "$SESSION_ENV" "API_MS_SECURE_KEY"
require_non_placeholder "$SESSION_ENV" "NCMEC_USER"
require_non_placeholder "$SESSION_ENV" "NCMEC_PASS"
require_non_placeholder "$SESSION_ENV" "NCMEC_BASE"

# CDN secrets
require_non_placeholder "$CDN_ENV" "API_DATA_SALT"

# Client public key (still required for a working deployment)
require_non_placeholder "$CLIENT_ENV" "REACT_APP_HCAPTCHA_SITE_KEY"

# Client public host must not be empty in release deployments
if [ "${ENV_API_NODE_ENV:-}" = "release" ]; then
  require_non_placeholder "$CLIENT_ENV" "REACT_APP_PUBLIC_HOST"
  require_non_placeholder "$CLIENT_ENV" "REACT_APP_PRIVATE_HOST"
fi
