// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

//
//
// Playwright-only seed data.
// This file is executed conditionally from mongo_init.sh when API_PLAYWRIGHT_MODE=true.
//
// Purpose:
// - Provide deterministic App Invite Codes for Playwright E2E tests that create users on the fly.
//
// NOTE:
// - These values are intentionally hardcoded and should NOT ship to prod.
// - If API_DATA_SALT changes, AES decrypt of these codes will fail; that is acceptable in E2E
//   as long as tests only require redeem/lookup semantics consistent with the configured salt.

print("=== [PW] Seeding Playwright E2E documents ===")

// Load pure JavaScript crypto library (no Node.js!)
print("[PW] Loading crypto libraries...")
try {
  load('./libs/crypto-js.js')
  if (typeof CryptoJS === 'undefined') {
    throw new Error("CryptoJS failed to load")
  }
  print("[PW] CryptoJS is available.")
} catch (e) {
  print("[PW] ERROR loading crypto-js.js: " + e.message)
  print("[PW] Stack: " + e.stack)
  throw e
}

const API_DATA_SALT = process.env.API_DATA_SALT || 'REPLACE'
print("[PW] API_DATA_SALT: " + (API_DATA_SALT === 'REPLACE' ? 'REPLACE (NOT SET!)' : '***SET***'))

db = db.getSiblingDB('PubSub_MDB')
print("[PW] Active DB is now: " + db.getName())

function sha256Base64(text) {
  // Must match Crypto node semantics: base64(sha256(text + API_DATA_SALT))
  return CryptoJS.SHA256(text + API_DATA_SALT).toString(CryptoJS.enc.Base64)
}

function aesEncrypt(text) {
  // Must match Crypto node semantics: CryptoJS AES encrypt with API_DATA_SALT
  return CryptoJS.AES.encrypt(text, API_DATA_SALT).toString()
}

function pad2(n) { return (n < 10 ? '0' : '') + n }

// Deterministic codes for Playwright to create users on the fly
// Format: XXXXXXXX-XXXXXX01 .. XXXXXXXX-XXXXXX10
const codesPlain = []
for (let i = 1; i <= 10; i++) {
  codesPlain.push(`XXXXXXXX-XXXXXX${pad2(i)}`)
}

const inviteCodes = codesPlain.map(code => ({
  codeEncrypted: aesEncrypt(code),
  codeHashed: sha256Base64(code),
  usedBy: null,
  dateUsedEpoch: null
}))

db.AppInviteCodeSets.updateOne(
  { _id: 0 }, // deterministic ID for tests
  {
    $set: {
      createdBy: { uuid: 0 }, // ROOT
      dateCreatedEpoch: 1700000000000,
      inviteCodes
    }
  },
  { upsert: true }
)

print("=== [PW] Seed complete ===")


