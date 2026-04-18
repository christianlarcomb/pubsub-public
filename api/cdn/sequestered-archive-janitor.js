// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * Sequestered-Archive Janitor
 *
 * Purpose:
 *   This process ensures that any sequestered archives (e.g., encrypted CSAM
 *   evidence packages) are automatically deleted once they exceed the legally
 *   mandated retention period.
 *
 * Legal Basis:
 *   - 18 U.S.C. § 2258A(h)(1), as amended by the REPORT Act (Pub. L. 118–59, May 7, 2024).
 *   - This statute requires electronic service providers to preserve materials
 *     submitted to the NCMEC CyberTipline for 1 year following the report.
 *   - The period was previously 90 days but was extended to 1 year by the 2024 amendment.
 *
 * Implementation Notes:
 *   - Files are checked on startup and periodically (every 6 hours).
 *   - Any file older than 365 days (based on creation time) is securely deleted.
 *   - This ensures compliance with federal law while preventing indefinite storage
 *     of sensitive material beyond the mandated period.
 *
 * Update Policy:
 *   - If Congress amends 18 U.S.C. § 2258A to change the retention period,
 *     update the RETAIN_MS constant in this script accordingly.
 */

import fs from 'fs'
import path from 'path'

// Must match the sealed archive root used by CDN middleware
const ARCHIVE_DIR = '/pubsub-ugc-sequestered'
const RETAIN_MS = 365 * 24 * 60 * 60 * 1000 // 1 yr

const nowMs = () => Date.now()

const wipeOld = dir => {
  let ents
  try { ents = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
  for (const e of ents) {
    const p = path.join(dir, e.name)
    try {
      if (e.isDirectory()) { wipeOld(p); continue }
      const st = fs.lstatSync(p)
      const created = st.birthtimeMs || st.mtimeMs
      if (nowMs() - created >= RETAIN_MS) fs.rmSync(p, { force: true })
    } catch {}
  }
}

export const startArchiveJanitor = () => {
  wipeOld(ARCHIVE_DIR) // run on launch
  setInterval(() => wipeOld(ARCHIVE_DIR), 6 * 60 * 60 * 1000) // check every 6h
}