#!/bin/bash
# Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
# Created by: Christian Larcomb
# This file is part of PubSub and is licensed under the GNU AGPLv3.
# See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

# Building Docker images (environment-agnostic - same images for both release and release-candidate)

# Environment Variable Updates
# Use CI_COMMIT_TAG directly (format: pubsub.<release type>.<yymmdd>.<hhmmss>)
# Example: pubsub.release.241228.143052 (guarantees uniqueness per release type)
IMG_VERSION_COMP="${CI_COMMIT_TAG}"
# Invalid version comp? Default to <release type>.<date>.<time>
[[ -z "$IMG_VERSION_COMP" ]] && IMG_VERSION_COMP="release.$(date +%y%m%d.%H%M%S)"

# Build image tags must be unique per job to avoid collisions on shared runners.
# These tags are used ONLY locally on the runner; registry tags are applied below.
BUILD_IMAGE_TAG="${BUILD_IMAGE_TAG:-build-${CI_PIPELINE_ID:-0}-${CI_JOB_ID:-0}}"
export BUILD_IMAGE_TAG
COMPOSE_FILE_PATH="${COMPOSE_FILE_PATH:-docker-compose.release_and_release_candidate.yml}"
export COMPOSE_FILE_PATH

# Docker Sign-in | Securely Conceal CI Registry Password
echo $CI_REGISTRY_PASSWORD | docker login -u $CI_REGISTRY_USER $CI_REGISTRY --password-stdin

# Building Docker Containers
# Use unique project name per pipeline run for isolation (prevents conflicts with concurrent builds)
COMPOSE_PROJECT_NAME="pubsub-build-${CI_JOB_ID:-$(date +%s)}"
export COMPOSE_PROJECT_NAME

echo "Building containers with docker compose (project: $COMPOSE_PROJECT_NAME)"
docker compose -p "$COMPOSE_PROJECT_NAME" -f "$COMPOSE_FILE_PATH" build
docker image ls

# Creating Registry Tags
echo Creating latest tags...

# --- REVERSE PROXY ---
## PROXY
docker image tag "proxy:${BUILD_IMAGE_TAG}" "$CI_REGISTRY_IMAGE/proxy:latest"
docker image tag "proxy:${BUILD_IMAGE_TAG}" "$CI_REGISTRY_IMAGE/proxy:$IMG_VERSION_COMP"

# --- CLI ---
## CLIENT
docker image tag "client:${BUILD_IMAGE_TAG}" "$CI_REGISTRY_IMAGE/client:latest"
docker image tag "client:${BUILD_IMAGE_TAG}" "$CI_REGISTRY_IMAGE/client:$IMG_VERSION_COMP"

# --- API ---
## CORE
docker image tag "core:${BUILD_IMAGE_TAG}" "$CI_REGISTRY_IMAGE/core:latest"
docker image tag "core:${BUILD_IMAGE_TAG}" "$CI_REGISTRY_IMAGE/core:$IMG_VERSION_COMP"
## CRYPTO
docker image tag "crypto:${BUILD_IMAGE_TAG}" "$CI_REGISTRY_IMAGE/crypto:latest"
docker image tag "crypto:${BUILD_IMAGE_TAG}" "$CI_REGISTRY_IMAGE/crypto:$IMG_VERSION_COMP"
## PAYIN
docker image tag "payin:${BUILD_IMAGE_TAG}"  "$CI_REGISTRY_IMAGE/payin:latest"
docker image tag "payin:${BUILD_IMAGE_TAG}"  "$CI_REGISTRY_IMAGE/payin:$IMG_VERSION_COMP"

# --- SOCKETS ---
## SESSION
docker image tag "session:${BUILD_IMAGE_TAG}" "$CI_REGISTRY_IMAGE/session:latest"
docker image tag "session:${BUILD_IMAGE_TAG}" "$CI_REGISTRY_IMAGE/session:$IMG_VERSION_COMP"
## CHAT
docker image tag "chat:${BUILD_IMAGE_TAG}" "$CI_REGISTRY_IMAGE/chat:latest"
docker image tag "chat:${BUILD_IMAGE_TAG}" "$CI_REGISTRY_IMAGE/chat:$IMG_VERSION_COMP"
## STREAM
docker image tag "stream:${BUILD_IMAGE_TAG}" "$CI_REGISTRY_IMAGE/stream:latest"
docker image tag "stream:${BUILD_IMAGE_TAG}" "$CI_REGISTRY_IMAGE/stream:$IMG_VERSION_COMP"

# --- EXT INT ---
## MDBIN
docker image tag "mdbin:${BUILD_IMAGE_TAG}" "$CI_REGISTRY_IMAGE/mdbin:latest"
docker image tag "mdbin:${BUILD_IMAGE_TAG}" "$CI_REGISTRY_IMAGE/mdbin:$IMG_VERSION_COMP"
## CDNIN
docker image tag "cdnin:${BUILD_IMAGE_TAG}" "$CI_REGISTRY_IMAGE/cdnin:latest"
docker image tag "cdnin:${BUILD_IMAGE_TAG}" "$CI_REGISTRY_IMAGE/cdnin:$IMG_VERSION_COMP"
# --- EXT ---
## MDB
docker image tag "mdb:${BUILD_IMAGE_TAG}"  "$CI_REGISTRY_IMAGE/mdb:latest"
docker image tag "mdb:${BUILD_IMAGE_TAG}"  "$CI_REGISTRY_IMAGE/mdb:$IMG_VERSION_COMP"
## CDN
docker image tag "cdn:${BUILD_IMAGE_TAG}"  "$CI_REGISTRY_IMAGE/cdn:latest"
docker image tag "cdn:${BUILD_IMAGE_TAG}"  "$CI_REGISTRY_IMAGE/cdn:$IMG_VERSION_COMP"

# Push all containers to local registry
echo "Pushing docker images to CI_REGISTRY"

docker image push --all-tags $CI_REGISTRY_IMAGE/proxy

docker image push --all-tags $CI_REGISTRY_IMAGE/client

docker image push --all-tags $CI_REGISTRY_IMAGE/core
docker image push --all-tags $CI_REGISTRY_IMAGE/crypto
docker image push --all-tags $CI_REGISTRY_IMAGE/payin

docker image push --all-tags $CI_REGISTRY_IMAGE/session
docker image push --all-tags $CI_REGISTRY_IMAGE/chat
docker image push --all-tags $CI_REGISTRY_IMAGE/stream

docker image push --all-tags $CI_REGISTRY_IMAGE/mdbin
docker image push --all-tags $CI_REGISTRY_IMAGE/cdnin

docker image push --all-tags $CI_REGISTRY_IMAGE/mdb
docker image push --all-tags $CI_REGISTRY_IMAGE/cdn