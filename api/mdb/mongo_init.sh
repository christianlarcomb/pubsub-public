#!/bin/bash

# Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
# Created by: Christian Larcomb
# This file is part of PubSub and is licensed under the GNU AGPLv3.
# See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

function ensureMongoDbPath {
    mkdir -p /home/mongodb
    chown -R mongodb:mongodb /home/mongodb || true
}

function mongoDaemonLaunch {
    # Allow passing additional mongod flags at runtime via environment variable.
    # Example:
    #   MONGOD_EXTRA_ARGS="--wiredTigerCacheSizeGB=0.6"
    # This is intentionally parsed as a simple whitespace-separated list.
    local -a extra_args=()
    if [ -n "${MONGOD_EXTRA_ARGS:-}" ]; then
        # shellcheck disable=SC2206
        extra_args=(${MONGOD_EXTRA_ARGS})
    fi

    ensureMongoDbPath

    if [ "$1" = "WITH_AUTH" ]; then
        echo "Launching the Mongo Daemon fully configured with auth enabled."
        # Launching foreground to ensure docker container continues to run.
        mongod \
            --auth \
            --keyFile "/usr/src/app/auth/security.keyfile" \
            --dbpath /home/mongodb \
            --bind_ip_all \
            --port 43080 \
            --replSet "rs0" \
            "${extra_args[@]}"
    elif [ "$1" = "NO_AUTH" ]; then
        echo "Launching the Mongo Daemon without auth enabled for configuration readiness."
        # Starting the Mongo Daemon w/out Auth
        # Launching in background with expectation of command-line adjustments.
        mongod \
            --dbpath /home/mongodb \
            --bind_ip_all \
            --port 43080 \
            --replSet "rs0" \
            "${extra_args[@]}" \
            &
    fi
}

function awaitDaemonLaunchAndReady {
    # Wait for the Mongod daemon to finish launching
    while ! pgrep -f "mongod" > /dev/null; do
        echo "The mongod daemon not available yet... waiting."
        sleep 1
    done

    echo "The mongod daemon available! giving 6s for it to fully launch..."
    WAIT_TIME=6
    SEC=0
    while [ $SEC -lt $WAIT_TIME ]; do
    echo "Waiting" $(($WAIT_TIME-$SEC)) "seconds..."
    sleep 1
    SEC=$(($SEC+1))
    done

    echo "Done! updating database configurations..."
}

function databasesInitialization {
    # Provide the instructions to Mongo Shell
    echo "Performing database operations:"
    echo "   - Initializing cluster."
    echo "   - Creating users for 'admin' and 'PubSub_MDB' databases."
    echo "   - Create database collections: Content, Users, Reports,"
    echo "                                  AppInviteCodeSets, ChatMessageEvents,"
    echo "                                  DmMessageEvents, DmRequests, and SignalBundles."
    echo "   - Create application 'root', 'mod', 'default', and 'banned' users."

    # NOTE: The environment substitutions are for the .env made available to this container.
    #       Make sure the .env has valid details.

    # Load .env file and export variables for use in scripts
    if [ -f ./.env ]; then
        echo "Loading environment variables from .env file..."
        set -a  # Automatically export all variables
        source ./.env
        set +a  # Stop automatically exporting
    else
        echo "WARNING: .env file not found. Using default/fallback values."
    fi

    # Additional calls
    mongosh --port 43080 < ./inits/1_initialize_replica_sets.js || { echo "ERROR: Failed to initialize replica sets"; exit 1; }
    # Update DB_ADMIN_PASS, DB_APPACCESS_PASS then exec.
    envsubst '$DB_ADMIN_PASS $DB_APPACCESS_PASS' < ./inits/2_create_database_users.js | mongosh --port 43080 || { echo "ERROR: Failed to create database users"; exit 1; }
    # Additional calls
    mongosh --port 43080 < ./inits/3_create_app_collections.js || { echo "ERROR: Failed to create collections"; exit 1; }
    # Runtime encryption script - passes environment variables to mongosh
    # Environment variables are read from .env and exported, then passed to mongosh
    # Use env to pass environment variables to mongosh process
    env API_DATA_SALT="${API_DATA_SALT:-REPLACE}" \
        API_SALT_ROUNDS="${API_SALT_ROUNDS:-10}" \
        USER_ROOT_PASS="${USER_ROOT_PASS:-REPLACE}" \
        USER_MOD_PASS="${USER_MOD_PASS:-REPLACE}" \
        USER_DEFAULT_PASS="${USER_DEFAULT_PASS:-REPLACE}" \
        USER_BANNED_PASS="${USER_BANNED_PASS:-REPLACE}" \
        mongosh --port 43080 < ./inits/4_create_app_default_documents.js

    # Playwright-only E2E seed data (kept out of prod by default).
    if [ "${API_PLAYWRIGHT_MODE:-false}" = "true" ]; then
        echo "[PW] API_PLAYWRIGHT_MODE=true -> seeding Playwright E2E documents"
        env API_DATA_SALT="${API_DATA_SALT:-REPLACE}" \
          mongosh --port 43080 < ./inits/5_seed_playwright_e2e_documents.js || { echo "ERROR: Failed to seed Playwright E2E documents"; exit 1; }
    else
        echo "[PW] API_PLAYWRIGHT_MODE!=true -> skipping Playwright E2E seed"
    fi
}

function shutdownDatabaseDaemon {
    # Check if mongod is actually running
    if ! pgrep -f "mongod" > /dev/null; then
        echo "MongoDB is not running. Nothing to shut down."
        return 0
    fi

    # Send database shutdown signal
    echo "Sending shutdown signal to MongoDB..."
    if ! mongosh --port 43080 --eval 'use admin; db.shutdownServer();' 2>&1; then
        echo "WARNING: Shutdown command failed or returned error. Attempting force kill..."
        pkill -9 -f "mongod" || true
        sleep 2
        if ! pgrep -f "mongod" > /dev/null; then
            echo "MongoDB force killed successfully."
            return 0
        else
            echo "ERROR: Failed to kill MongoDB process."
            exit 1
        fi
    fi

    # Wait briefly for graceful shutdown (max 5 seconds)
    max_wait=5
    count=0
    while pgrep -f "mongod" > /dev/null && [ $count -lt $max_wait ]; do
        sleep 1
        count=$((count + 1))
    done

    # If still running, force kill it
    if pgrep -f "mongod" > /dev/null; then
        echo "MongoDB did not shut down gracefully. Force killing..."
        pkill -9 -f "mongod" || true
        sleep 2
        if pgrep -f "mongod" > /dev/null; then
            echo "ERROR: Failed to kill MongoDB process."
            exit 1
        fi
    fi

    echo "MongoDB has shut down. Continuing."
}

function establishSecurityKeyFileForAuthEnabledDaemon {
    echo "Forcing proper permissions for keyfile..."
    chmod 600 ./auth/security.keyfile
    chown mongodb:mongodb ./auth/security.keyfile

    echo "Checking for available security.keyfile..."
    if [ ! -f "./auth/security.keyfile" ]; then
        echo "The security.keyfile file not found. Generating..."
        ./auth/gen_sec_keyfile.sh
        echo "The security.keyfile file has been generated. Continuing."
    else
        echo "The security.keyfile file found! Continuing."
    fi
}

function isNotInitialized() {
  # Start the db with no auth
  mongoDaemonLaunch "NO_AUTH"
  awaitDaemonLaunchAndReady

  # Perform check if replica exists
  mongosh --port 43080 --quiet --eval '
    (async function() {
      const config = db.getSiblingDB("local").system.replset.findOne();
      quit(config ? 1 : 0);
    })();
  '
}

function nodeInit {
  # Perform initialization
  databasesInitialization

  # Shutdown DB before prepping.
  shutdownDatabaseDaemon

  # Establish required security key for authenticated daemon launch.
  establishSecurityKeyFileForAuthEnabledDaemon
}

function nodeLaunch {
  # Ensure its shutdown beforehand.
  shutdownDatabaseDaemon

  # Re-launch authentication-enabled daemon
  mongoDaemonLaunch "WITH_AUTH"
}

function preflightChecks {
  # Only perform checks in release or release-candidate environments
  if [ "$NODE_ENV" != "release" ] && [ "$NODE_ENV" != "release-candidate" ]; then
    return 0 # Skip checks in development
  fi

  # Common prohibited values
  PROHIBITED_VALUES=("REPLACE" "")

  # Environment variables to check with their specific prohibited values
  # Format: "ENV_VAR_NAME:prohibited_value1:prohibited_value2"
  ENV_CHECKS=(
    "API_DATA_SALT:REPLACE"
    "DB_ADMIN_PASS:REPLACE"
    "DB_APPACCESS_PASS:REPLACE"
    "USER_ROOT_PASS:REPLACE"
    "USER_MOD_PASS:REPLACE"
    "USER_DEFAULT_PASS:REPLACE"
    "USER_BANNED_PASS:REPLACE"
  )

  for check in "${ENV_CHECKS[@]}"; do
    IFS=':' read -r envVar prohibitedValue <<< "$check"
    value="${!envVar}"

    # Check if value is empty
    if [ -z "$value" ]; then
      echo "CRITICAL: $envVar is not set. Application cannot start in release."
      exit 1
    fi

    # Check if value matches prohibited value
    if [ "$value" = "$prohibitedValue" ]; then
      echo "CRITICAL: $envVar is set to prohibited value. Application cannot start in release."
      exit 1
    fi
  done
}

function main {
  # Perform preflight checks before initialization
  preflightChecks

  # Ensuring MongoDB User
  # Note: su mongodb without -c doesn't persist, but we need root for some operations
  # mongod will drop privileges internally if started as root

  # Checking if already initialized - if not then do so
  isNotInitialized && nodeInit

  # Launch the node per usual
  nodeLaunch
}

# Calling script main
main "$@"
