// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import axios from 'axios'
import FormData from 'form-data'
import { NODES } from '../config/nodes.config.js'

/**
 * Get the microservice secure key
 * This key is required for all internal node API calls (MDB, MDBIN, Crypto, CDN, CDNIN)
 * In dev/test environments, the value is guaranteed to be "REPLACE" (only changed in CI/CD for production)
 * @returns {string} The API_MS_SECURE_KEY value ("REPLACE" for dev/test)
 */
export function getMsSecureKey() {
  return 'REPLACE'
}

/**
 * Default users available in the database for testing
 * These users are created during database initialization
 * Default passwords are set to 'REPLACE' for all users in a test environment
 */
export const DEFAULT_USERS = {
  ROOT: {
    email: 'root@pubsubllc.com',
    password: 'REPLACE'
  },
  MOD: {
    email: 'mod@pubsubllc.com',
    password: 'REPLACE'
  },
  DEFAULT: {
    email: 'default@pubsubllc.com',
    password: 'REPLACE'
  },
  BANNED: {
    email: 'banned@pubsubllc.com',
    password: 'REPLACE'
  }
}

/**
 * Login with a default user and return tokens
 * @param {string} userType - One of 'ROOT', 'MOD', 'DEFAULT', 'BANNED'
 * @returns {Promise<{ajwt: string, sjwt: string, uuid: string}>}
 */
export async function loginWithDefaultUser(userType = 'DEFAULT') {
  const user = DEFAULT_USERS[userType]
  if (!user) {
    throw new Error(`Invalid user type: ${userType}. Must be one of: ROOT, MOD, DEFAULT, BANNED`)
  }

  try {
    // Login form must match client exactly: { data: { email, password } }
    // Header must include: { context: 'login' }
    const response = await axios.post(`${NODES.CORE.url}/api/v1/core/access/login`, {
      data: {
        email: user.email,
        password: user.password
      }
    }, {
      headers: {
        context: 'login'
      }
    })

    if (response.status === 200 && response.data['PubSub Response']?.payload) {
      // Login response payload is an array: [sjwtContents, ajwtContents]
      const [sjwtContents, ajwtContents] = response.data['PubSub Response'].payload
      
      if (!sjwtContents || !ajwtContents) {
        throw new Error('Login failed: Missing JWT tokens in response')
      }
      
      return {
        ajwt: ajwtContents.token,
        sjwt: sjwtContents.token,
        uuid: sjwtContents.ids?.uuid,
        suid: sjwtContents.ids?.suid,
        email: user.email
      }
    }
    throw new Error('Login failed: Invalid response structure')
  } catch (error) {
    console.error(`Failed to login with ${userType} user:`, error.response?.data || error.message)
    throw error
  }
}

/**
 * Get an authenticated AJWT token for testing
 * Logs in with DEFAULT user if not already authenticated
 * @param {string} userType - One of 'ROOT', 'MOD', 'DEFAULT', 'BANNED'
 * @returns {Promise<string>} AJWT token
 */
export async function getAuthToken(userType = 'DEFAULT') {
  const auth = await loginWithDefaultUser(userType)
  return auth.ajwt
}

/**
 * Default user IDs (from database initialization)
 * These IDs are guaranteed to exist in test environments
 */
const DEFAULT_USER_IDS = {
  ROOT: 0,
  MOD: 1,
  DEFAULT: 2,
  BANNED: 3
}

/**
 * Generate tokens directly for a user (bypasses login flow)
 * Useful for testing suspended users who cannot login normally
 * @param {string} userType - One of 'ROOT', 'MOD', 'DEFAULT', 'BANNED'
 * @returns {Promise<{ajwt: string, sjwt: string, uuid: string, suid: string, email: string}>}
 */
export async function generateTokensForUser(userType = 'DEFAULT') {
  const user = DEFAULT_USERS[userType]
  if (!user) {
    throw new Error(`Invalid user type: ${userType}. Must be one of: ROOT, MOD, DEFAULT, BANNED`)
  }

  const userId = DEFAULT_USER_IDS[userType]
  if (userId === undefined) {
    throw new Error(`Unknown user ID for type: ${userType}`)
  }

  const msSecureKey = getMsSecureKey()

  try {
    // Generate tokens via Crypto node
    const cryptoUri = `${NODES.CRYPTO.url}/api/v1/crypto/generate`
    const cryptoBody = {
      ids: { uuid: userId },
      typesRequested: { sjwt: true, ajwt: true }
    }
    const cryptoHeaders = {
      headers: {
        context: 'jwts',
        'ms-secure-key': msSecureKey
      }
    }

    const genTokensResults = await axios.post(cryptoUri, cryptoBody, cryptoHeaders)
    const [sjwtContents, ajwtContents] = genTokensResults?.data['PubSub Response']?.payload

    if (!sjwtContents || !ajwtContents) {
      throw new Error('Token generation failed: Missing tokens in response')
    }

    return {
      ajwt: ajwtContents.token,
      sjwt: sjwtContents.token,
      uuid: sjwtContents.ids?.uuid,
      suid: sjwtContents.ids?.suid,
      email: user.email
    }
  } catch (error) {
    console.error(`Failed to generate tokens for ${userType} user:`, error.response?.data || error.message)
    throw error
  }
}

/**
 * Build FormData for user creation with proper structure
 * @param {Object} params - User creation parameters
 * @param {string} params.email - User email
 * @param {string} params.username - Username
 * @param {string} params.password - Password
 * @param {string} params.inviteCode - Invite code (or aic)
 * @param {boolean} params.is18Plus - Age verification flag
 * @param {boolean} params.tosAgreed - TOS agreement flag
 * @returns {FormData} FormData object ready to send
 */
export function buildUserCreationFormData({ email, username, password, inviteCode, is18Plus = true, tosAgreed = true, avatarCdnPath = '/profile_defaults/primary/astronaught.png', bannerCdnPath = '/profile_defaults/secondary/boat.png' }) {
  const configObject = {
    user: {
      identifier: {
        username: username
      },
      media: {
        // User creation requires avatar/banner CDN paths (default paths) or uploaded image files
        avatarCdnPath: avatarCdnPath,
        bannerCdnPath: bannerCdnPath,
        colors: {
          primaryColorHex: '#000000',
          secondaryColorHex: '#FFFFFF',
          nameColorHex: '#000000'
        }
      },
      secured: {
        credentials: {
          email: email,
          password: password
        }
      }
    },
    meta: {
      inviteCode: inviteCode, // Can also use 'aic' as alias
      is18Plus: is18Plus,
      tosAgreed: tosAgreed
    }
  }

  const formData = new FormData()
  const configBuffer = Buffer.from(JSON.stringify(configObject), 'utf8')
  formData.append('config', configBuffer, {
    filename: 'config.json',
    contentType: 'application/json'
  })
  formData.append('primaryImage', null)
  formData.append('secondaryImage', null)

  return formData
}

/**
 * Build FormData for card creation/update with proper structure
 * @param {Object} cardData - Card data object
 * @returns {FormData} FormData object ready to send
 */
export function buildCardFormData(cardData) {
  // cardData should already be in the correct structure: { card: { content: {...}, preferences: { content: {...} } } }
  // Just create FormData from it - no additional processing needed
  const formData = new FormData()
  const configBuffer = Buffer.from(JSON.stringify(cardData), 'utf8')
  formData.append('config', configBuffer, {
    filename: 'config.json',
    contentType: 'application/json'
  })
  
  // Generate a minimal valid PNG buffer (1x1 pixel, red)
  // Card creation requires an image file - cannot be null
  // Using a base64-encoded minimal PNG that Sharp can process
  // This is a valid 1x1 red pixel PNG
  const pngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  const pngBuffer = Buffer.from(pngBase64, 'base64')
  
  formData.append('primaryImage', pngBuffer, {
    filename: 'test-card-image.png',
    contentType: 'image/png'
  })

  return formData
}

/**
 * Build FormData for user/card update with proper structure
 * @param {Object} updateData - Update data object
 * @returns {FormData} FormData object ready to send
 */
export function buildUpdateFormData(updateData) {
  // User update requires config file with location and update structure
  // See: api/core/Core_APIware_t.js:1670-1776
  // Valid locations: 'preferences', 'media.colors', 'media.avatar', 'media.banner'
  // If updateData already has location and update, use it directly
  // Otherwise, assume updateData is the update object and default location to 'preferences'
  const configObject = updateData.location 
    ? updateData  // Already has location and update structure
    : {
        location: 'preferences',
        update: updateData
      }

  const formData = new FormData()
  const configBuffer = Buffer.from(JSON.stringify(configObject), 'utf8')
  formData.append('config', configBuffer, {
    filename: 'config.json',
    contentType: 'application/json'
  })

  return formData
}

// Shared test user cache (created once in global setup, reused across all tests)
let sharedTestUser = null

/**
 * Get the shared test user created in global setup
 * This prevents invite code exhaustion by reusing a single user across all tests
 * @returns {Object|null} Shared test user object or null if not available
 */
export function getSharedTestUser() {
  if (sharedTestUser) {
    return sharedTestUser
  }
  
  // Try to load from environment variable (set by global setup)
  if (process.env.E2E_SHARED_USER) {
    try {
      sharedTestUser = JSON.parse(process.env.E2E_SHARED_USER)
      return sharedTestUser
    } catch (error) {
      console.warn('Failed to parse E2E_SHARED_USER from environment:', error.message)
    }
  }
  
  return null
}

/**
 * Create a random user via Core API
 * 
 * **IMPORTANT:** This function now returns the shared test user created in global setup
 * to prevent invite code exhaustion. All tests will use the same user.
 * 
 * Note: Account creation uses hCaptcha and does NOT require authentication
 * 
 * Sends multipart/form-data with config file containing the proper structure:
 * {
 *   user: {
 *     identifier: { username },
 *     secured: { credentials: { email, password } }
 *   },
 *   meta: {
 *     inviteCode (or aic),
 *     is18Plus,
 *     tosAgreed
 *   }
 * }
 */
export async function createRandomUser() {
  // First, try to return the shared test user (created in global setup)
  const shared = getSharedTestUser()
  if (shared) {
    // Return a copy to prevent mutation
    return {
      ...shared,
      // Add a unique identifier to distinguish test runs if needed
      _isShared: true
    }
  }
  
  // Fallback: If shared user not available, create a new one (shouldn't happen in normal flow)
  console.warn('Shared test user not found, creating new user (this should not happen in normal test flow)')
  
  const timestamp = Date.now()
  const email = `e2e-test-${timestamp}@pubsub.test`
  const username = `user${timestamp}`
  const password = 'TestPassword123!'
  // Use invite code 01 (shared user should have already used this, but fallback in case)
  const inviteCode = 'XXXXXXXX-XXXXXX01'

  const formData = buildUserCreationFormData({
    email,
    username,
    password,
    inviteCode,
    is18Plus: true,
    tosAgreed: true,
    avatarCdnPath: '/profile_defaults/primary/astronaught.png',
    bannerCdnPath: '/profile_defaults/secondary/boat.png'
  })

  try {
    const response = await axios.post(`${NODES.CORE.url}/api/v1/core/create`, formData, {
      headers: {
        ...formData.getHeaders(),
        'context': 'user',
        'hCaptcha-Site-Key': process.env.REACT_APP_HCAPTCHA_SITE_KEY || 'test-site-key',
        'hCaptcha-Response': process.env.REACT_APP_PLAYWRIGHT_MODE === 'true' ? 'mock-hcaptcha-token' : 'test-token'
      },
      maxBodyLength: Infinity,
      maxContentLength: Infinity
    })
    
    // User creation response structure:
    // response.data['PubSub Response'].payload.user.secured.sjwt.ids.uuid
    const pubSubResponse = response.data['PubSub Response']
    if (!pubSubResponse?.payload?.user?.secured) {
      throw new Error('Invalid user creation response structure')
    }
    
    const user = pubSubResponse.payload.user
    const sjwt = user.secured.sjwt
    const ajwt = user.secured.ajwt
    
    return {
      email,
      username,
      password,
      uuid: sjwt.ids?.uuid,
      suid: sjwt.ids?.suid,
      ajwt: ajwt.token,
      sjwt: sjwt.token,
      response: response.data
    }
  } catch (error) {
    console.error('Failed to create user:', error.response?.data || error.message)
    throw error
  }
}

/**
 * Verify User exists in MDBIN
 * Note: queryDepth and context header are required for MDBIN queries
 */
export async function verifyUserInDB(uuid) {
  try {
    // MDBIN Query - MDBIN is an internal node and requires ms-secure-key header
    // findType must be 'one', 'multi', or 'id' (not 'user')
    // queryDepth is required: 'unsecured' or 'secured'
    // context header is required: 'user', 'card', 'report', 'appinvitecodeset', 'suggestion'
    // filterBy must use _id (not uuid) - documents use _id as the primary key
    const response = await axios.post(`${NODES.MDBIN.url}/api/v1/mdbin/query`, {
      findType: 'one', // Required: 'one', 'multi', or 'id' (not 'user')
      queryDepth: 'unsecured', // Use 'unsecured' for basic verification
      filterBy: { _id: uuid } // Use _id, not uuid - documents use _id as primary key
    }, {
      headers: {
        'ms-secure-key': getMsSecureKey(),
        'context': 'user' // Required: determines which schema to use
      }
    })
    
    return response.data['PubSub Response']?.payload?.[0] || response.data.payload?.[0] || response.data.data?.[0]
  } catch (error) {
    console.error('Failed to verify user in DB:', error.response?.data || error.message)
    throw error
  }
}

/**
 * Verify Session batch data exists for a user
 * Note: Session API /api/v1/session/query requires context header ('suspension' or 'sessionbatch')
 * This function queries session batch data to verify a session exists
 */
export async function verifySession(uuid) {
  try {
    // Session API requires context header and ms-secure-key
    // Use 'sessionbatch' context to query session batch data (hash and device count)
    const response = await axios.post(`${NODES.SESSION.url}/api/v1/session/query`, {
      uuid
    }, {
      headers: {
        'ms-secure-key': getMsSecureKey(),
        'context': 'sessionbatch' // Required: 'suspension' or 'sessionbatch'
      }
    })
    
    return response.data['PubSub Response']?.payload || response.data.data
  } catch (error) {
    console.error('Failed to verify session:', error.response?.data || error.message)
    throw error
  }
}
