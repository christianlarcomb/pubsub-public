// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// Runtime encryption: Credentials are encrypted inline using pure JS libraries
// Environment variables are passed from mongo_init.sh and read from process.env

// Load pure JavaScript crypto libraries
// Note: These libraries are loaded from ./libs/ directory
print("Loading crypto libraries...");
try {
    load('./libs/crypto-js.js');
    print("crypto-js.js loaded.");
    if (typeof CryptoJS === 'undefined') {
        print("ERROR: CryptoJS is not defined after loading!");
        throw new Error("CryptoJS failed to load");
    }
    print("CryptoJS is available.");
} catch (e) {
    print("ERROR loading crypto-js.js: " + e.message);
    print("Stack: " + e.stack);
    throw e;
}

try {
    load('./libs/bcryptjs.js');
    print("bcryptjs.js loaded.");
    if (typeof bcrypt === 'undefined') {
        print("ERROR: bcrypt is not defined after loading!");
        throw new Error("bcrypt failed to load");
    }
    print("bcrypt is available.");
} catch (e) {
    print("ERROR loading bcryptjs.js: " + e.message);
    print("Stack: " + e.stack);
    throw e;
}

print("All crypto libraries loaded successfully.");

// Access CryptoJS and bcrypt from global scope (they're loaded as browser/UMD bundles)
// crypto-js.js exposes CryptoJS globally
// bcryptjs.js exposes bcrypt globally (UMD format)

// Read environment variables (passed from mongo_init.sh)
const API_DATA_SALT = process.env.API_DATA_SALT || 'REPLACE';
const API_SALT_ROUNDS = parseInt(process.env.API_SALT_ROUNDS || '10', 10);

// Max safe integer for JS Number (Mongo "double"); used for seeding internal users
// Fallback literal keeps older shells safe if MAX_SAFE_INTEGER is missing.
const MAX_WATCH_SECONDS = Number.MAX_SAFE_INTEGER || 9007199254740991;

// Email addresses (hardcoded as they're not sensitive)
const ROOT_EMAIL = 'root@pubsubllc.com';
const MOD_EMAIL = 'mod@pubsubllc.com';
const DEFAULT_EMAIL = 'default@pubsubllc.com';
const BANNED_EMAIL = 'banned@pubsubllc.com';

// Read plaintext passwords from environment
const USER_ROOT_PASS = process.env.USER_ROOT_PASS || 'REPLACE';
const USER_MOD_PASS = process.env.USER_MOD_PASS || 'REPLACE';
const USER_DEFAULT_PASS = process.env.USER_DEFAULT_PASS || 'REPLACE';
const USER_BANNED_PASS = process.env.USER_BANNED_PASS || 'REPLACE';

// Log environment variable values (for debugging)
print("=== Environment Variables ===");
print("API_DATA_SALT: " + (API_DATA_SALT === 'REPLACE' ? 'REPLACE (NOT SET!)' : '***SET***'));
print("API_SALT_ROUNDS: " + API_SALT_ROUNDS);
print("USER_ROOT_PASS: " + (USER_ROOT_PASS === 'REPLACE' ? 'REPLACE (NOT SET!)' : '***SET***'));
print("USER_MOD_PASS: " + (USER_MOD_PASS === 'REPLACE' ? 'REPLACE (NOT SET!)' : '***SET***'));
print("USER_DEFAULT_PASS: " + (USER_DEFAULT_PASS === 'REPLACE' ? 'REPLACE (NOT SET!)' : '***SET***'));
print("USER_BANNED_PASS: " + (USER_BANNED_PASS === 'REPLACE' ? 'REPLACE (NOT SET!)' : '***SET***'));

// Encrypt credentials inline using same algorithms as crypto node
print("=== Encrypting Credentials ===");
// SHA256: CryptoJS.SHA256(text + salt).toString(CryptoJS.enc.Base64)
// AES: CryptoJS.AES.encrypt(text, salt).toString()
// bcrypt: bcrypt.hashSync(password, saltRounds)

let ROOT_EMAIL_HASHED, ROOT_EMAIL_ENCRYPTED, ROOT_PASS_ENCRYPTED;
let MOD_EMAIL_HASHED, MOD_EMAIL_ENCRYPTED, MOD_PASS_ENCRYPTED;
let DEFAULT_EMAIL_HASHED, DEFAULT_EMAIL_ENCRYPTED, DEFAULT_PASS_ENCRYPTED;
let BANNED_EMAIL_HASHED, BANNED_EMAIL_ENCRYPTED, BANNED_PASS_ENCRYPTED;

try {
    print("Encrypting ROOT user credentials...");
    ROOT_EMAIL_HASHED = CryptoJS.SHA256(ROOT_EMAIL + API_DATA_SALT).toString(CryptoJS.enc.Base64);
    ROOT_EMAIL_ENCRYPTED = CryptoJS.AES.encrypt(ROOT_EMAIL, API_DATA_SALT).toString();
    ROOT_PASS_ENCRYPTED = bcrypt.hashSync(USER_ROOT_PASS, API_SALT_ROUNDS);
    print("ROOT user credentials encrypted successfully.");
} catch (e) {
    print("ERROR encrypting ROOT credentials: " + e.message);
    print("Stack: " + e.stack);
    throw e;
}

try {
    print("Encrypting MOD user credentials...");
    MOD_EMAIL_HASHED = CryptoJS.SHA256(MOD_EMAIL + API_DATA_SALT).toString(CryptoJS.enc.Base64);
    MOD_EMAIL_ENCRYPTED = CryptoJS.AES.encrypt(MOD_EMAIL, API_DATA_SALT).toString();
    MOD_PASS_ENCRYPTED = bcrypt.hashSync(USER_MOD_PASS, API_SALT_ROUNDS);
    print("MOD user credentials encrypted successfully.");
} catch (e) {
    print("ERROR encrypting MOD credentials: " + e.message);
    print("Stack: " + e.stack);
    throw e;
}

try {
    print("Encrypting DEFAULT user credentials...");
    DEFAULT_EMAIL_HASHED = CryptoJS.SHA256(DEFAULT_EMAIL + API_DATA_SALT).toString(CryptoJS.enc.Base64);
    DEFAULT_EMAIL_ENCRYPTED = CryptoJS.AES.encrypt(DEFAULT_EMAIL, API_DATA_SALT).toString();
    DEFAULT_PASS_ENCRYPTED = bcrypt.hashSync(USER_DEFAULT_PASS, API_SALT_ROUNDS);
    print("DEFAULT user credentials encrypted successfully.");
} catch (e) {
    print("ERROR encrypting DEFAULT credentials: " + e.message);
    print("Stack: " + e.stack);
    throw e;
}

try {
    print("Encrypting BANNED user credentials...");
    BANNED_EMAIL_HASHED = CryptoJS.SHA256(BANNED_EMAIL + API_DATA_SALT).toString(CryptoJS.enc.Base64);
    BANNED_EMAIL_ENCRYPTED = CryptoJS.AES.encrypt(BANNED_EMAIL, API_DATA_SALT).toString();
    BANNED_PASS_ENCRYPTED = bcrypt.hashSync(USER_BANNED_PASS, API_SALT_ROUNDS);
    print("BANNED user credentials encrypted successfully.");
} catch (e) {
    print("ERROR encrypting BANNED credentials: " + e.message);
    print("Stack: " + e.stack);
    throw e;
}

// Log encrypted values (first 20 chars for verification)
print("=== Encrypted Values (first 20 chars) ===");
print("ROOT_PASS_ENCRYPTED: " + ROOT_PASS_ENCRYPTED.substring(0, 20) + "...");
print("MOD_PASS_ENCRYPTED: " + MOD_PASS_ENCRYPTED.substring(0, 20) + "...");
print("DEFAULT_PASS_ENCRYPTED: " + DEFAULT_PASS_ENCRYPTED.substring(0, 20) + "...");
print("BANNED_PASS_ENCRYPTED: " + BANNED_PASS_ENCRYPTED.substring(0, 20) + "...");

// Use correct database
print("=== Switching to PubSub_MDB database ===");
db = db.getSiblingDB('PubSub_MDB')

// Create ROOT user
print("=== Creating ROOT user ===");
const rootResult = db.Users.updateOne(
  { _id: 0 }, // ROOT user
  {
    $set: {
      // Identification sets
      "identifier.username": [{
        "content": "ps0",
        "suid":    0
      }],
      // Title Set
      "identifier.title": [{
        "content": "peak",
        "suid":    0
      }],
      // Bio Set
      "identifier.bio": [{
        "content": "nothing to see here",
        "suid":    0
      }],
      // Colors Set
      "media.colors": [{
        "primaryColorHex":   "#2A2DEE",
        "secondaryColorHex": "#2A2DEE",
        "nameColorHex":      "#2A2DEE",
      }],
      // Image Sets
      "media.avatar": [{ "cdnPath": "/profile_defaults/primary/coffee.png" }],
      "media.banner": [{ "cdnPath": "/profile_defaults/secondary/sky.png"  }],
      // Default Preferences
      "preferences": [{
        "meta": {
          "dateEpoch": -1,
        },
        "content": {
          "AppConfig_Appearance_Theme":                   0,
          "AppConfig_Accessability_AlwaysUnderlineLinks": false,
          "AppConfig_Modes_DeveloperMode":                false,
          "AppConfig_Modes_SuggestionsMode":              false,
          "AppConfig_Modes_RsMode":                       false,
          "AppConfig_Language":                           "en"
        }
      }],
      // Access/Permissions Set
      "status.access":      { "level": 5, "expirationEpoch": -1 },   // Tier 6 (highest) | infinite non-expiration
      "status.permissions": [{ "level": 2, "expirationEpoch": -1 }], // Admin (highest) | infinite non-expiration
      // Watch Seconds
      "status.balances.watchSeconds": {
        "480p_60fps":   MAX_WATCH_SECONDS,
        "480p_120fps":  MAX_WATCH_SECONDS,
        "720p_60fps":   MAX_WATCH_SECONDS,
        "720p_120fps":  MAX_WATCH_SECONDS,
        "1080p_60fps":  MAX_WATCH_SECONDS,
        "1080p_120fps": MAX_WATCH_SECONDS,
        "1440p_60fps":  MAX_WATCH_SECONDS,
        "1440p_120fps": MAX_WATCH_SECONDS,
        "2160p_60fps":  MAX_WATCH_SECONDS,
        "2160p_120fps": MAX_WATCH_SECONDS
      },
      // Email Set
      "secured.credentials.email.content.hashed": ROOT_EMAIL_HASHED,
      "secured.credentials.email.content.encrypted": ROOT_EMAIL_ENCRYPTED,
      "secured.credentials.email.suid":           0,
      // Password Set
      "secured.credentials.password": [{
        "content": { "hashed": ROOT_PASS_ENCRYPTED },
        "suid":   0
      }]
    }
  },
  { upsert: true } // inserts new doc if _id doesn't exist
);
print("ROOT user result: matched=" + rootResult.matchedCount + ", modified=" + rootResult.modifiedCount + ", upserted=" + (rootResult.upsertedId ? 1 : 0));

// Create MOD user
print("=== Creating MOD user ===");
const modResult = db.Users.updateOne(
  { _id: 1 }, // MOD user
  {
    $set: {
      // Identification sets
      "identifier.username": [{
        "content": "ps1",
        "suid":    0
      }],
      // Title Set
      "identifier.title": [{
        "content": "sub-peak",
        "suid":    0
      }],
      // Bio Set
      "identifier.bio": [{
        "content": "nothing to see here",
        "suid":    0
      }],
      // Colors Set
      "media.colors": [{
        "primaryColorHex":   "#2A2DEE",
        "secondaryColorHex": "#2A2DEE",
        "nameColorHex":      "#2A2DEE",
      }],
      // Image Sets
      "media.avatar": [{ "cdnPath": "/profile_defaults/primary/coffee.png" }],
      "media.banner": [{ "cdnPath": "/profile_defaults/secondary/sky.png"  }],
      // Default Preferences
      "preferences": [{
        "meta": {
          "active":    true,
          "dateEpoch": -1,
        },
        "content": {
          "AppConfig_Appearance_Theme":                   0,
          "AppConfig_Accessability_AlwaysUnderlineLinks": false,
          "AppConfig_Modes_DeveloperMode":                false,
          "AppConfig_Modes_SuggestionsMode":              false,
          "AppConfig_Modes_RsMode":                       false,
          "AppConfig_Language":                           "en"
        }
      }],
      // Access/Permissions Set
      "status.access":      { "level": 5, "expirationEpoch": -1 }, // Tier 6 (highest) | infinite non-expiration
      "status.permissions": [{ "level": 1, "expirationEpoch": -1 }], // Mod  (high)    | infinite non-expiration
      // Watch Seconds
      "status.balances.watchSeconds": {
        "480p_60fps":   MAX_WATCH_SECONDS,
        "480p_120fps":  MAX_WATCH_SECONDS,
        "720p_60fps":   MAX_WATCH_SECONDS,
        "720p_120fps":  MAX_WATCH_SECONDS,
        "1080p_60fps":  MAX_WATCH_SECONDS,
        "1080p_120fps": MAX_WATCH_SECONDS,
        "1440p_60fps":  MAX_WATCH_SECONDS,
        "1440p_120fps": MAX_WATCH_SECONDS,
        "2160p_60fps":  MAX_WATCH_SECONDS,
        "2160p_120fps": MAX_WATCH_SECONDS
      },
      // Email Set
      "secured.credentials.email.content.hashed": MOD_EMAIL_HASHED,
      "secured.credentials.email.content.encrypted": MOD_EMAIL_ENCRYPTED,
      "secured.credentials.email.suid":           0,
      // Password Set
      "secured.credentials.password": [{
        "content": { "hashed": MOD_PASS_ENCRYPTED },
        "suid":   0
      }]
    }
  },
  { upsert: true } // inserts new doc if _id doesn't exist
);
print("MOD user result: matched=" + modResult.matchedCount + ", modified=" + modResult.modifiedCount + ", upserted=" + (modResult.upsertedId ? 1 : 0));

// Create DEFAULT user
print("=== Creating DEFAULT user ===");
const defaultResult = db.Users.updateOne(
  { _id: 2 }, // DEFAULT user
  {
    $set: {
      // Identification sets
      "identifier.username": [{
        "content": "ps2",
        "suid":    0
      }],
      // Title Set
      "identifier.title": [{
        "content": "sub-peak",
        "suid":    0
      }],
      // Bio Set
      "identifier.bio": [{
        "content": "nothing to see here",
        "suid":    0
      }],
      // Colors Set
      "media.colors": [{
        "primaryColorHex":   "#2A2DEE",
        "secondaryColorHex": "#2A2DEE",
        "nameColorHex":      "#2A2DEE",
      }],
      // Image Sets
      "media.avatar": [{ "cdnPath": "/profile_defaults/primary/coffee.png" }],
      "media.banner": [{ "cdnPath": "/profile_defaults/secondary/sky.png"  }],
      // Default Preferences
      "preferences": [{
        "meta": {
          "active":    true,
          "dateEpoch": -1,
        },
        "content": {
          "AppConfig_Appearance_Theme":                   0,
          "AppConfig_Accessability_AlwaysUnderlineLinks": false,
          "AppConfig_Modes_DeveloperMode":                false,
          "AppConfig_Modes_SuggestionsMode":              false,
          "AppConfig_Modes_RsMode":                       false,
          "AppConfig_Language":                           "en"
        }
      }],
      // Access/Permissions Set
      "status.access":      { "level": 5, "expirationEpoch": -1 },   // Tier 6 (highest) | infinite non-expiration
      "status.permissions": [{ "level": 0, "expirationEpoch": -1 }], // Default (normal)  | infinite non-expiration
      // Watch Seconds
      "status.balances.watchSeconds": {
        "480p_60fps":   MAX_WATCH_SECONDS,
        "480p_120fps":  MAX_WATCH_SECONDS,
        "720p_60fps":   MAX_WATCH_SECONDS,
        "720p_120fps":  MAX_WATCH_SECONDS,
        "1080p_60fps":  MAX_WATCH_SECONDS,
        "1080p_120fps": MAX_WATCH_SECONDS,
        "1440p_60fps":  MAX_WATCH_SECONDS,
        "1440p_120fps": MAX_WATCH_SECONDS,
        "2160p_60fps":  MAX_WATCH_SECONDS,
        "2160p_120fps": MAX_WATCH_SECONDS
      },
      // Email Set
      "secured.credentials.email.content.hashed": DEFAULT_EMAIL_HASHED,
      "secured.credentials.email.content.encrypted": DEFAULT_EMAIL_ENCRYPTED,
      "secured.credentials.email.suid":           0,
      // Password Set
      "secured.credentials.password": [{
        "content": { "hashed": DEFAULT_PASS_ENCRYPTED },
        "suid":   0
      }]
    }
  },
  { upsert: true } // inserts new doc if _id doesn't exist
);
print("DEFAULT user result: matched=" + defaultResult.matchedCount + ", modified=" + defaultResult.modifiedCount + ", upserted=" + (defaultResult.upsertedId ? 1 : 0));

// Create BANNED user
print("=== Creating BANNED user ===");
const bannedResult = db.Users.updateOne(
  { _id: 3 }, // BANNED user
  {
    $set: {
      // Identification sets
      "identifier.username": [{
        "content": "ps3",
        "suid":    0
      }],
      // Title Set
      "identifier.title": [{
        "content": "sub-peak",
        "suid":    0
      }],
      // Bio Set
      "identifier.bio": [{
        "content": "nothing to see here",
        "suid":    0
      }],
      // Colors Set
      "media.colors": [{
        "primaryColorHex":   "#2A2DEE",
        "secondaryColorHex": "#2A2DEE",
        "nameColorHex":      "#2A2DEE",
      }],
      // Image Sets
      "media.avatar": [{ "cdnPath": "/profile_defaults/primary/coffee.png" }],
      "media.banner": [{ "cdnPath": "/profile_defaults/secondary/sky.png"  }],
      // Default Preferences
      "preferences": [{
        "meta": {
          "active":    true,
          "dateEpoch": -1,
        },
        "content": {
          "AppConfig_Appearance_Theme":                   0,
          "AppConfig_Accessability_AlwaysUnderlineLinks": false,
          "AppConfig_Modes_DeveloperMode":                false,
          "AppConfig_Modes_SuggestionsMode":              false,
          "AppConfig_Modes_RsMode":                       false,
          "AppConfig_Language":                           "en"
        }
      }],
      // Access/Permissions Set
      "status.access":      { "level": 5, "expirationEpoch": -1 },    // Tier 6 (highest) | infinite non-expiration
      "status.permissions": [{ "level": -1, "expirationEpoch": -1 }], // Suspended      | infinite non-expiration
      // Email Set
      "secured.credentials.email.content.hashed": BANNED_EMAIL_HASHED,
      "secured.credentials.email.content.encrypted": BANNED_EMAIL_ENCRYPTED,
      "secured.credentials.email.suid":           0,
      // Password Set
      "secured.credentials.password": [{
        "content": { "hashed": BANNED_PASS_ENCRYPTED },
        "suid":   0
      }]
    }
  },
  { upsert: true } // inserts new doc if _id doesn't exist
);
print("BANNED user result: matched=" + bannedResult.matchedCount + ", modified=" + bannedResult.modifiedCount + ", upserted=" + (bannedResult.upsertedId ? 1 : 0));

print("=== User creation complete ===");
