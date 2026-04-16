// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { CronJob } from 'cron'
import { LogInfo } from './LogMessage_t.js'

const __filename = 'PeriodicsScheduler_t.js'

/**
 * Periodic task scheduler for PubSub nodes
 * 
 * Manages scheduled tasks (cron jobs) for nodes. Provides registration, removal,
 * and control (start/stop) of periodic tasks. Uses the `cron` library for scheduling.
 * 
 * @class PeriodicsScheduler_t
 */
export default
class PeriodicsScheduler_t {
  /**
   * Creates a new PeriodicsScheduler_t instance
   * 
   * @param {Object} appConfig - Application configuration object
   * @param {Object} [options] - Optional scheduler configuration
   */
  constructor(appConfig, options)
  {
    this.appConfig = appConfig
    this.options = options
  }

  /**
   * Registers a new periodic task
   * 
   * Creates and registers a cron job that will execute at the specified schedule.
   * The job is stored in appConfig.registrations.periodics for later management.
   * 
   * @param {Object} config - Periodic task configuration
   * @param {number} [config._id=0] - Unique periodic ID (required)
   * @param {string} [config.cronTime='0-59 * * * * *'] - Cron expression (required, default: every second)
   * @param {Function} [config.onTick=null] - Callback to fire on tick (required)
   * @param {Function} [config.onComplete=null] - Cleanup callback on job stop (optional)
   * @param {boolean} [config.start=false] - Run the job immediately after registration (optional)
   * @param {string} [config.timeZone='America/New_York'] - Timezone for scheduling (optional)
   * @param {Object} [config.context=null] - Context object for `this` reference in callbacks (optional)
   * @param {boolean} [config.runOnInit=false] - Fire onTick immediately on registration (optional)
   * @param {number} [config.utcOffset=null] - UTC offset override (optional)
   * @param {boolean} [config.unrefTimeout=true] - Allow parent process to exit without waiting (optional)
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Writes to: appConfig.registrations.periodics (appends new periodic task)
   * - May start cron job immediately if config.start is true
   * 
   * @example
   * // Register a periodic task that runs every 5 minutes
   * scheduler.registerPeriodic({
   *   _id: 1,
   *   cronTime: '0 0,5,10,15,20,25,30,35,40,45,50,55 * * * *', // Every 5 minutes
   *   onTick: () => console.log('Periodic task executed'),
   *   start: true
   * })
   */
  registerPeriodic({
    _id          = 0,                  // [Required] Periodic ID
    cronTime     = '0-59 * * * * *',   // [Required] Call every second
    onTick       = null,               // [Required] Callback to fire on tick
    onComplete   = null,               // [Optional] Cleanup callback on job stop
    start        = false,              // [Optional] Run the job after constructor is finished
    timeZone     = 'America/New_York', // [Optional] Timezone
    context      = null,               // [Optional] Which object to have as context for reference to *this*
    runOnInit    = false,              // [Optional] Requisite initialization immediate onTick firing
    utcOffset    = null,               // [Optional] Specify offset of timezone provided
    unrefTimeout = true                // [Optional] Parent process retains application control for process stopping
  })
  {
    LogInfo(this.appConfig?.meta?.name, __filename, `Adding periodic with id (${_id}) for the ${this.appConfig?.meta?.name} node`)

    const cronJob = new CronJob(
      cronTime, 
      onTick, 
      onComplete, 
      start, 
      timeZone, 
      context, 
      runOnInit, 
      utcOffset, 
      unrefTimeout
    )

    this.appConfig.registrations.periodics = [
      ...this.appConfig.registrations.periodics,
      { _id, cronJob }
    ]
  }

  /**
   * Removes a periodic task by ID
   * 
   * Stops the cron job and removes it from the registrations array.
   * 
   * @param {number} periodicId - The ID of the periodic task to remove
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Reads from: appConfig.registrations.periodics
   * - Writes to: appConfig.registrations.periodics (removes periodic task)
   * - Stops the cron job before removal
   */
  removePeriodic(periodicId)
  {
    LogInfo(this.appConfig?.meta?.name, __filename, `Removing periodic with id (${periodicId})`)
    const cronIdx = this.appConfig.registrations.periodics.findIndex(cronObj => cronObj?._id === periodicId)
    this.appConfig.registrations.periodics[cronIdx]?.cronJob?.stop()
    this.appConfig.registrations.periodics.splice(cronIdx, 1)
  }

  /**
   * Starts a periodic task by ID
   * 
   * @param {number} periodicId - The ID of the periodic task to start
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Reads from: appConfig.registrations.periodics
   * - Starts the cron job
   */
  startPeriodic(periodicId)
  {
    LogInfo(this.appConfig?.meta?.name, __filename, `Starting periodic with id (${periodicId})`)
    const cronIdx = this.appConfig.registrations.periodics.findIndex(cronObj => cronObj?._id === periodicId)
    this.appConfig.registrations.periodics[cronIdx]?.cronJob?.start()
  }

  /**
   * Stops a periodic task by ID
   * 
   * @param {number} periodicId - The ID of the periodic task to stop
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Reads from: appConfig.registrations.periodics
   * - Stops the cron job
   */
  stopPeriodic(periodicId)
  {
    LogInfo(this.appConfig?.meta?.name, __filename, `Stopping periodic with id (${periodicId})`)
    const cronIdx = this.appConfig.registrations.periodics.findIndex(cronObj => cronObj?._id === periodicId)
    this.appConfig.registrations.periodics[cronIdx]?.cronJob?.stop()
  }

  /**
   * Starts all registered periodic tasks
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Reads from: appConfig.registrations.periodics
   * - Starts all cron jobs
   */
  startAllPeriodics()
  {
    LogInfo(this.appConfig?.meta?.name, __filename, `Starting all periodics`)
    this.appConfig.registrations.periodics.map(cronObj => cronObj.cronJob.start())
  }

  /**
   * Stops all registered periodic tasks
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Reads from: appConfig.registrations.periodics
   * - Stops all cron jobs
   */
  stopAllPeriodics()
  {
    LogInfo(this.appConfig?.meta?.name, __filename, `Stopping all periodics`)
    this.appConfig.registrations.periodics.map(cronObj => cronObj.cronJob.stop())
  }

  /**
   * Prints a report of all registered periodic tasks
   * 
   * @todo Implement this method
   * 
   * @returns {void}
   */
  printPeriodicsReport()
  {
  }
}