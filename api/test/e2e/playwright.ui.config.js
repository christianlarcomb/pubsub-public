// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import baseConfig from './playwright.config.js';

/**
 * UI-only Playwright config
 *
 * - Disables globalSetup so we can debug UI flows without needing the
 *   shared test user or full backend stack.
 * - Forces trace capture for easier debugging.
 */
export default {
  ...baseConfig,
  // Skip globalSetup for UI-only runs (no shared test user, no Core requirement)
  globalSetup: undefined,
  // For local debugging we usually don't want retries; a single failure is enough
  retries: 0,
  use: {
    ...baseConfig.use,
    // Always record trace for UI debugging
    trace: 'on',
  },
};
