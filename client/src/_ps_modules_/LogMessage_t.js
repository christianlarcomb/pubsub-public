// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// import dotenv from 'dotenv'
// note: not necessary for client - already available in the runtime environment

/**
 * Structured logging system for PubSub nodes
 * 
 * Provides color-coded console logging with support for different log levels
 * (INFO, WARN, DBG, ERR). Log levels are controlled via the LOG_LEVEL
 * environment variable (comma-separated list of enabled levels).
 * 
 * @module LogMessage_t
 */

/* eslint-disable no-unused-vars */

/** @constant {string} ANSI_CLR_BLACK - ANSI escape code for black text */
const ANSI_CLR_BLACK = '\u001b[30m'
const ANSI_CLR_RED = '\u001b[31m'
const ANSI_CLR_GREEN = '\u001b[32m'
const ANSI_CLR_YELLO = '\u001b[33m'
const ANSI_CLR_BLUE = '\u001b[34m'
const ANSI_CLR_MAGENTA = '\u001b[35m'
const ANSI_CLR_CYAN = '\u001b[36m'
const ANSI_CLR_WHITE = '\u001b[37m'

/**
 * Checks if a log level is enabled via environment variable
 * 
 * @param {string} logLevel - Log level to check (INFO, WARN, DBG, ERR)
 * @returns {boolean} True if the log level is enabled
 * 
 * @sideeffects
 * - Reads from: process.env.REACT_APP_LOG_LEVEL (comma-separated list of enabled levels)
 */
function isLogLevelEnabled(logLevel){
  const logLevels = (process.env.REACT_APP_LOG_LEVEL || 'WARN,ERR').split(',')
  return logLevels.includes(logLevel)
}

/**
 * Core logging function that formats and outputs log messages
 * 
 * Formats log messages with color-coded output including node name, timestamp,
 * log level, filename, and message. Optionally logs additional data if provided.
 * Only logs if the specified level is enabled via LOG_LEVEL environment variable.
 * 
 * @param {string} level - Log level (INFO, WARN, DBG, ERR)
 * @param {string} node - Node name (e.g., 'Core', 'Session', 'MDBIN')
 * @param {string} file - Source filename
 * @param {string} message - Log message
 * @param {*} [data] - Optional additional data to log
 * 
 * @returns {void}
 * 
 * @sideeffects
 * - Reads from: process.env.LOG_LEVEL
 * - Writes to: console (formatted log output)
 */
function LogMessage(level, node, file, message, data)
{
  // Ignore if log level is not present in .env
  if (!isLogLevelEnabled(level))
    return

  const date = new Date();

  const determinedColor = (() => {
    switch(level){
    case 'INFO': return ANSI_CLR_CYAN
    case 'WARN': return ANSI_CLR_YELLO
    case 'DBG': return ANSI_CLR_BLUE
    case 'ERR': return ANSI_CLR_RED
    }
  })()

  const nodeStr       = `[PubSub:${node}]`?.padEnd(23)
  const dateTimeStr   = date?.toLocaleString()?.padEnd(25)
  const logLevelStr   = level?.padEnd(8)
  const fileStr       = file?.padEnd(25)
  const messageStr    = String(message)?.padEnd(40)

  console.log(
    ANSI_CLR_MAGENTA+
    nodeStr+

    ANSI_CLR_WHITE+
    dateTimeStr+

    determinedColor+
    logLevelStr+

    ANSI_CLR_WHITE+
    fileStr+

    determinedColor+
    messageStr
  )

  // If data is provided, log it
  data && console.log(data)
}

/**
 * Logs an informational message (INFO level)
 * 
 * @param {string} node - Node name
 * @param {string} file - Source filename
 * @param {string} message - Log message
 * @param {*} [data] - Optional additional data
 */
function LogInfo  (node, file, message, data){ LogMessage('INFO', node, file, message, data) }

/**
 * Logs a warning message (WARN level)
 * 
 * @param {string} node - Node name
 * @param {string} file - Source filename
 * @param {string} message - Log message
 * @param {*} [data] - Optional additional data
 */
function LogWarn  (node, file, message, data){ LogMessage('WARN', node, file, message, data) }

/**
 * Logs a debug message (DBG level)
 * 
 * @param {string} node - Node name
 * @param {string} file - Source filename
 * @param {string} message - Log message
 * @param {*} [data] - Optional additional data
 */
function LogDebug (node, file, message, data){ LogMessage('DBG', node, file, message, data)  }

/**
 * Logs an error message (ERR level)
 * 
 * @param {string} node - Node name
 * @param {string} file - Source filename
 * @param {string} message - Log message
 * @param {*} [data] - Optional additional data (typically error object)
 */
function LogErr   (node, file, message, data){ LogMessage('ERR',  node, file, message, data) }

export {
  LogInfo,
  LogWarn,
  LogDebug,
  LogErr
}
