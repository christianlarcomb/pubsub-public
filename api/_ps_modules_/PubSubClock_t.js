// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

const __filename = 'PubSubClock_t.js'

/**
 * Epoch offset for PubSub timestamp calculations
 * 
 * Represents August 5th, 2024 in milliseconds. Used to calculate relative
 * timestamps from the PubSub epoch rather than Unix epoch.
 * 
 * @constant {number} PUBSUB_EPOCH_OFFSET
 */
const PUBSUB_EPOCH_OFFSET = 1722816000000 // Represented in Milli-seconds

/**
 * PubSub clock utility for time operations
 * 
 * Provides methods to get current date/time as a formatted string or as
 * an epoch timestamp relative to the PubSub epoch (August 5th, 2024).
 * All timestamps are in America/New_York timezone.
 * 
 * @class PubSubClock_t
 */
export default
class PubSubClock_t {
  /**
   * Creates a new PubSubClock_t instance
   * 
   * @param {Object} appConfig - Application configuration object
   */
  constructor (appConfig)
  { 
    this.appConfig = appConfig
  }

  /**
   * Gets the current date and time as a formatted string
   * 
   * Returns the current date/time formatted according to en-US locale
   * conventions in America/New_York timezone.
   * 
   * @returns {string} Formatted date/time string (e.g., "12/25/2024, 3:45:30 PM")
   * 
   * @example
   * const clock = new PubSubClock_t(appConfig)
   * const dateStr = clock.getDateTimeAsString()
   * // Returns: "12/25/2024, 3:45:30 PM"
   */
  getDateTimeAsString ()
  {
    const dateAsString = new Date().toLocaleString('en-US', {timeZone: 'America/New_York'})

    // LogInfo(this.appConfig?.meta?.name, __filename, `Current date as string: ${dateAsString}`)

    return dateAsString
  }

  /**
   * Gets the current date and time as an epoch timestamp
   * 
   * Returns the current time as milliseconds since the PubSub epoch
   * (August 5th, 2024). This is used throughout the system for consistent
   * timestamp calculations.
   * 
   * @returns {number} Milliseconds since PubSub epoch (August 5th, 2024)
   * 
   * @example
   * const clock = new PubSubClock_t(appConfig)
   * const epoch = clock.getDateTimeAsEpoch()
   * // Returns: 1234567890 (milliseconds since PubSub epoch)
   */
  getDateTimeAsEpoch ()
  {
    return Date.now() - PUBSUB_EPOCH_OFFSET
  }
}
