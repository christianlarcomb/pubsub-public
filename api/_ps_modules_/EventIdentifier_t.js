// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * Event identifier constants for Socket.IO event naming conventions
 * 
 * These constants define the prefixes, suffixes, and event types used throughout
 * the PubSub system for Socket.IO event communication. They ensure consistent
 * event naming across all nodes.
 * 
 * @module EventIdentifier_t
 */

/** @constant {string} IS_RES - Required event prefix (e.g., 'create#user') */
const IS_RES       = '!.'
const IS_SEMI_RES  = '?.'
const E_CREATE     = 'create'
const E_DELETE     = 'delete'
const E_UPDATE     = 'update'
const SPEC_CRD     = 'card'
const SPEC_USR     = 'user'
const SPEC_MSG     = 'message'
const SPEC_REP     = 'report'
const SPEC_SUG     = 'suggestion'
const SPEC_AIC     = 'aic'
const SPEC_SBD     = 'sbd'
const SPEC_NIL     = undefined
const SPEC_CRD_TAG = '#card'
const SPEC_USR_TAG = '#user'
const IS_ACK       = '-ack'

export {
  IS_RES,
  IS_SEMI_RES,
  E_CREATE,
  E_DELETE,
  E_UPDATE,
  SPEC_CRD,
  SPEC_USR,
  SPEC_MSG,
  SPEC_REP,
  SPEC_SUG,
  SPEC_AIC,
  SPEC_SBD,
  SPEC_NIL,
  SPEC_CRD_TAG,
  SPEC_USR_TAG,
  IS_ACK
}
