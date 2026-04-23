# CI/CD Pipeline Scripts

This directory contains scripts and configurations for the complete CI/CD deployment pipeline to Oracle Cloud Infrastructure (OCI).

## Directory Structure

### `send/` - Files Sent to OCI Server
- **`docker-compose.deploy.release_and_release_candidate.yml`** (repo root) - Shared deploy compose used for release and release-candidate OCI deployments (registry images with health checks)

### `utilities/` - CI/CD Pipeline Utilities
- **`docker-compose.release_and_release_candidate.yml`** - Shared strict compose file used for building release and release-candidate Docker images in CI/CD and local testing (located in repo root)
- **`deploy_to_oci.sh`** - CI/CD script that creates deployment bundles and transmits them to OCI server
- **`multi.gen_envs.sh`** - Generates .env files from .template.env files
- **`ci.apply_env_overrides.sh`** - Applies GitLab CI/CD variable overrides to .env files
- **`dockerize.build_nodes.sh`** - Builds all Docker images using the compose file selected by `COMPOSE_FILE_PATH`

### `external/` - External Server Scripts
- **`receive-deployment.cron.sh`** - Server-side script that extracts bundles, manages containers, and handles rollbacks. Can be executed remotely via SSH or run as a cron job.

## Deployment Flow

1. **CI Stage**: `utilities/multi.gen_envs.sh` + `utilities/ci.apply_env_overrides.sh` create populated .env files
2. **Build Stage**: `utilities/dockerize.build_nodes.sh` builds images and pushes to registry
3. **Deploy Stage**: `utilities/deploy_to_oci.sh` creates bundle, transmits to OCI, and **executes the deployment script remotely**
4. **Runtime**: `external/receive-deployment.cron.sh` extracts bundle and manages container lifecycle

## Execution Modes

The deployment script (`external/receive-deployment.cron.sh`) supports two execution modes:

- **Remote Execution (Recommended)**: Automatically executed by `deploy_to_oci.sh` after bundle transmission. Ensures immediate, controlled deployment with the specific bundle file.
- **Cron Mode**: Can be set up as a cron job to watch for new bundles. Accepts no arguments and finds the latest bundle automatically.

## Server Setup

The deployment script must be deployed to the OCI server at:
```
/opt/pubsub/cicd/external/receive-deployment.cron.sh
```

The script should be executable:
```bash
chmod +x /opt/pubsub/cicd/external/receive-deployment.cron.sh
```

## Architecture

- Zero-downtime deployments with health checks and rollback capability
- Secure bundle transmission over SSH
- Comprehensive error handling and logging
- Modern Docker Compose (plugin) enforcement