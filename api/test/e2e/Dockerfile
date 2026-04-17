#!/bin/sh
# Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
# Created by: Christian Larcomb
# This file is part of PubSub and is licensed under the GNU AGPLv3.
# See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

# Playwright test runner container
# Runs E2E tests against the PubSub application

# Note: Base image is pinned by digest; avoid constant `--platform` for better portability/linting.
# Use official Playwright image which includes browsers and dependencies
# Digest-pinned for security: prevents tag mutation attacks
FROM mcr.microsoft.com/playwright:v1.57.0-noble@sha256:57fae5814f69e51732ca6f6c664ba86629761d276d2c2b7b6bc2bbba2c453f0c

LABEL maintainer="christian.c.larcomb@pubsubllc.com"
LABEL description="Playwright E2E test runner for PubSub"

WORKDIR /app

# Copy package files first for better layer caching
COPY package.json ./

# Install dependencies
RUN npm install

# Copy test files
COPY config/ ./config/
COPY helpers/ ./helpers/
COPY specs/ ./specs/
COPY scripts/ ./scripts/
COPY playwright.config.js ./
COPY playwright.api.config.js ./
COPY playwright.ui.config.js ./
COPY global-setup.js ./

# Default command runs tests
CMD ["npx", "playwright", "test"]
