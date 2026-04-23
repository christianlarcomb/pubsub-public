// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import Socketware_t  from './ps_modules/Socketware_t.js'
import { LogInfo }   from './ps_modules/LogMessage_t.js'
import PubSubClock_t from './ps_modules/PubSubClock_t.js'
import axios         from 'axios'
import { getSocketObjectsInRoom, normalizeSnowflakeId, detectAndSanitize } from './ps_modules/CommonHelperFuncs_t.js'

const __filename = 'Chat_Socketware_t.js'

/**
 * Chat Socketware - Socket.IO event handlers for Chat node
 * 
 * This class extends Socketware_t to provide Socket.IO event handlers for the Chat microservice.
 * It handles chat room management (join/leave), message creation/deletion, user moderation,
 * and content filtering.
 * 
 * @class Chat_Socketware_t
 * @extends {Socketware_t}
 * 
 * @param {Object} appConfig - Application configuration object
 * @param {Object} appConfig.meta - Metadata about this node (name, ip, port, rootDir)
 * @param {Object} appConfig.storage - In-memory storage (Cards, Chats, Users, etc.)
 * @param {Object} appConfig.cache - In-memory cache
 * @param {Object} appConfig.drivers - External service drivers (socket, http, etc.)
 * @param {Object} appConfig.middleware - Common socket middleware instance
 * 
 * @example
 * const chatSocketware = new Chat_Socketware_t({
 *   meta: { name: 'Chat', ip: '127.0.0.1', port: 3003, rootDir: '/path/to/chat' },
 *   storage: { Cards: [], Chats: [], Users: [] },
 *   cache: {},
 *   drivers: { socket: io },
 *   middleware: commonSocketMiddleware
 * })
 */
export default
class Chat_Socketware_t extends Socketware_t {
  /**
   * Creates an instance of Chat_Socketware_t
   * 
   * @param {Object} appConfig - Application configuration object
   */
  constructor(appConfig){
    super(appConfig)
    // Perform preflight checks before initialization
    this.preflightChecks()
  }

  /**
   * Initializes the Chat Socketware
   * 
   * Configures middleware and registers all socket event handlers.
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Configures socket middleware via super.configure_Middleware()
   * - Registers event handlers via perform_EventRegistrations()
   */
  initialize()
  {
    super.configure_Middleware()
    this.perform_EventRegistrations()

    super.initialize()
  }

  /**
   * Registers socket event handlers for Chat node
   * 
   * Registers the following events:
   * - `join#chat`: User joins a chat room (Card)
   * - `leave#chat`: User leaves a chat room
   * - `moderate#user`: Moderator actions (mute, suspend, mod)
   * - `create#message`: User sends a message
   * - `delete#message`: Moderator deletes a message
   * - `fetch#message`: Fetch a message by ID
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Registers socket event listeners via super.registerEvent()
   * - Logs registration start and completion
   * - Calls super.perform_EventRegistrations() for base handlers
   */
  perform_EventRegistrations()
  {
    LogInfo('Chat', __filename, 'Performing Chat socket.on event registrations...')

    // User-specific Event Handler Registrations
    super.registerEvent(socket=>socket.on('join#chat',   (data,cb)=>this.handle_JoinChat(socket, data, cb)))
    super.registerEvent(socket=>socket.on('leave#chat',  (data,cb)=>this.handle_LeaveChat(socket, data, cb)))

    super.registerEvent(socket=>socket.on('moderate#user', (data,cb)=>this.handle_UpdateUser(socket, data, cb)))

    // Engagement-specific Event Handler Registrations
    super.registerEvent(socket=>socket.on('create#message', (data,cb)=>this.handle_CreateMessage(socket, data, cb)))
    super.registerEvent(socket=>socket.on('delete#message', (data,cb)=>this.handle_RedactMessage(socket, data, cb)))
    super.registerEvent(socket=>socket.on('fetch#message', (data,cb)=>this.handle_FetchMessage(socket, data, cb)))

    // Registering the disconnect event to just leave a chat if part of one
    super.registerEvent(socket=>socket.on('disconnect', ()=> this.handle_LeaveChat(socket)))

    LogInfo('Chat', __filename, 'Chat socket.on event registrations complete.')

    // Perform all other traditional request subscription.
    super.perform_EventRegistrations()
  }
  
  /**
   * Handles query requests with array flattening
   * 
   * Overrides parent handle_Query to add array flattening and ID normalization modes.
   * 
   * @param {Object} socket - Socket.IO socket object
   * @param {string} contentCtx - Content context (EI_t.SPEC_CRD, EI_t.SPEC_USR, etc.)
   * @param {Object} emitData - Query parameters
   * @param {Function} callback - Callback function for response
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Calls super.handle_Query() with custom query modes
   */
  handle_Query(socket, contentCtx, emitData, callback)
  {
    // Flatten array on query
    const custom_query = { ...emitData, modes: { arrayFlatten: true, normalizeIds: true }}
    super.handle_Query(socket, contentCtx, custom_query, callback)
  }

  /**
   * Handles user joining a chat room (Card)
   * 
   * Validates user permissions, checks for suspensions, updates impression tracking,
   * and joins the socket to the Card room. Returns chat metadata to the user.
   * 
   * Socket Event: `join#chat`
   * 
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Join request data
   * @param {string} data.cardId - Card ID to join
   * @param {Function} callback - Callback function for response
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Reads from: this.appConfig.storage.Cards, this.appConfig.storage.Chats, socket.locals
   * - Writes to: chatRef.impressions (count, uuids Set), socket.locals.references
   * - Emits socket events: 'join#card-ack' to other users in the room
   * - Joins socket to Card room
   * 
   * @throws {callback} { success: false, message: string } - Validation failed
   * @throws {callback} { success: true, message: string, data: Object } - Success
   * 
   * @note
   * - Validates Card accessibility and user permissions
   * - Checks for chat-level suspensions (separate from Card-level)
   * - Prevents double connection (idempotent)
   * - Updates impression tracking (unique user count)
   */
  handle_JoinChat(socket, data, callback)
  {
    // Grab current time object
    const psClock     = new PubSubClock_t()
    const currentTime = psClock?.getDateTimeAsEpoch()

    // Useful vars
    const { cardId=undefined } = data
    const selfId = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)

    // Check join readiness flag
    const readinessFlag = this.appConfig.cache.JoinReadinessFlags?.[selfId]
    if (!readinessFlag || readinessFlag.expiresAt < currentTime || readinessFlag.cardId !== cardId)
    {
      callback && callback({ success: false, message: 'Join not authorized. Please join via Session first.' })
      return
    }

    // # Card validation(s)
    const { isAccessible, contentRef: chatRef, cardRef, errors: content_errs } = this.middleware.isContentAccessibleCheck(cardId, 'Chats')
    if (!isAccessible)
    {
      callback && callback({ success: false, message: content_errs.join('|') })
      return
    }

    // # User Validation(s)
    // ## Application Level
    const { isAvail: isPermissable, errors: user_errs }  = this.middleware.isUserPermissableCheck(socket, cardRef)
    if (!isPermissable)
    {
      callback && callback({ success: false, message: user_errs.join('|') })
      return
    }
    // ## Card Level
    const userExpirationRef = chatRef?.meta?.member_statuses?.suspended?.find(usr => normalizeSnowflakeId(usr?.uuid) === normalizeSnowflakeId(socket?.locals?.references?.db?.userDocRef?._id))
    const isUserSuspendedFromChat = userExpirationRef?.expiration === -1 || userExpirationRef?.expiration >= currentTime
    if (isUserSuspendedFromChat)
    {
      callback && callback({ success: false, message: 'You cannot join cards you have been suspended from!' })
      return
    }

    // ~~~ VALIDATION COMPLETE - Continue... ~~~

    // 0. Useful vars

    // Update impression tracking
    const isImpressionNotAccountedFor = !chatRef.impressions.uuids.has(selfId)
    if (isImpressionNotAccountedFor) {
      chatRef.impressions.uuids.add(selfId)
      chatRef.impressions.count = [...chatRef.impressions.uuids].length
    }

    // 3.) Update Socket Locals
    socket.locals.references.db.cardDocRef = chatRef?.meta?.cardRef
    socket.locals.references.chat.chatRef  = chatRef

    // 4.) Create reduced copy of data to return
    const chatRefReduced = structuredClone(chatRef)
    chatRefReduced.impressions.uuids = [...chatRefReduced.impressions.uuids]
    delete chatRefReduced.meta.cardRef

    // 5. Join room
    const isAlreadyWithinRoom = socket?.rooms?.has(cardId)
    !isAlreadyWithinRoom && socket?.join(cardId)

    // 6.) Craft reduced user doc.
    const selfDocRef = socket?.locals?.references?.db?.userDocRef
    const selfDocNormalized = {
      _id: normalizeSnowflakeId(selfDocRef._id),
      identifier: {
        bio:      selfDocRef?.identifier?.bio?.at(-1),
        title:    selfDocRef?.identifier?.title?.at(-1),
        username: selfDocRef?.identifier?.username?.at(-1)
      },
      media: {
        avatar: selfDocRef?.media?.avatar?.at(-1),
        banner: selfDocRef?.media?.banner?.at(-1),
        colors: selfDocRef?.media?.colors?.at(-1)
      },
      preferences: selfDocRef?.preferences?.at(-1),
      status: {
        access: selfDocRef?.status?.access,
        permissions: selfDocRef?.status?.permissions?.at(-1)
      }
    }

    // 7.) OTHERS SEND - chat meta data updated + user document who joined
    this?.io?.to(cardId)?.emit('join#card-ack', { chat: chatRefReduced, user: selfDocNormalized})

    // 8.) Remove readiness flag
    delete this.appConfig.cache.JoinReadinessFlags[selfId]

    // 9.) SELF RETURN - chat information
    callback && callback({ success: true, message: 'Successfully joined the Card.', data: chatRefReduced })
  }


  /**
   * Handles user leaving a chat room (Card)
   * 
   * Removes user from impression tracking, leaves the socket room, and notifies
   * other users in the room.
   * 
   * Socket Event: `leave#chat`
   * 
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} _ - Unused data parameter
   * @param {Function} callback - Callback function for response
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Reads from: socket.locals.references, this.appConfig.storage.Chats
   * - Writes to: chatRef.impressions (count, uuids Set), socket.locals.references (clears)
   * - Emits socket events: 'leave#card-ack' to other users in the room
   * - Leaves socket from Card room
   * 
   * @throws {callback} { success: false, message: string } - Validation failed or nothing to do
   * @throws {callback} { success: true, message: string } - Success
   * 
   * @note
   * - Validates Card accessibility and user permissions
   * - Disables capacity check for leave operations
   * - Disables already-connected check for leave operations
   */
  handle_LeaveChat(socket, _, callback)
  {
    // Assumed to be populated.
    let cardId = normalizeSnowflakeId(socket?.locals?.references?.db?.cardDocRef?._id)
    let selfId = normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid)

    if (!cardId) { return callback && callback({ success: false, message: 'Nothing to do.' }) }

    // # Card validation(s)
    const { isAccessible, contentRef: chatRef, cardRef, errors: content_errs } = this.middleware.isContentAccessibleCheck(cardId, 'Chats', { capacityCheck: false }) // opt: disable cap check
    if (!isAccessible)
    {
      callback && callback({ success: false, message: content_errs.join('|') })
      return
    }

    // # User Validation(s)
    const { isAvail: isPermissable, errors: user_errs } = this.middleware.isUserPermissableCheck(socket, cardRef, { alreadyConnCheck: false }) // opt: disable already conn check
    if (!isPermissable)
    {
      callback && callback({ success: false, message: user_errs.join('|') })
      return
    }

    // ~~~ VALIDATION COMPLETE - Continue... ~~~

    // 1.) Leave Room
    socket.leave(cardId)

    // 2.) Purge self from connected UUIDs set
    chatRef?.impressions?.uuids?.delete(selfId)
    chatRef.impressions.count = [...chatRef.impressions.uuids].length

    // 3.) Update socket locals Card document reference
    socket.locals.references.db.cardDocRef  = undefined
    socket.locals.references.chat.chatRef   = undefined

    // 4.) Emit self-user id to others in chat (room)
    this.io.to(cardId).emit('leave#card-ack', { status: 'OK', message: 'User has left', data: { _id: selfId, connected_uuids: [...chatRef.impressions.uuids] }})

    // 5.) Send success ack
    callback && callback({ success: true, message: 'Successfully left the Card!' })
  }

  /**
   * Handles message creation in a chat room
   * 
   * Validates user permissions, checks message content against community standards,
   * validates chat preferences (access, mode, slow-seconds), generates message ID,
   * and broadcasts message to all users in the room.
   * 
   * Socket Event: `create#message`
   * 
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Message creation data
   * @param {string} data.message - Message text content
   * @param {Function} callback - Callback function for response
   * 
   * @returns {Promise<void>}
   * 
   * @sideeffects
   * - Reads from: socket.locals.references, this.appConfig.storage.Cards, this.appConfig.storage.Chats
   * - Makes HTTP requests to: Crypto node (snowflake ID generation)
   * - Writes to: chatRef.messages (pushes new message), socket.locals.meta.lastMessageEpoch
   * - Emits socket events: 'create#message-ack' to all users in the Card room
   * 
   * @throws {callback} { success: false, message: string } - Validation failed
   * @throws {callback} { success: true, message: string } - Success
   * 
   * @note
   * - Validates user is connected to a Card
   * - Checks for suspensions and mutes (chat-level)
   * - Applies content filtering (detectAndSanitize) based on Card preferences
   * - Validates chat access (open, self, verified), mode (normal, emote, silent), and slow-seconds
   * - Generates snowflake ID via Crypto node
   * - Message max length: 100 characters
   */
  async handle_CreateMessage(socket, data, callback)
  {
    // 0. Parse Request
    let { message } = data

    // 1. Define useful variables
    const userRef     = socket?.locals?.references?.db?.userDocRef
    const cardRef     = socket?.locals?.references?.db?.cardDocRef
    const chatRef     = socket?.locals?.references?.chat?.chatRef
    const cardId      = normalizeSnowflakeId(cardRef?._id)
    const psClock     = new PubSubClock_t()
    const currentTime = psClock?.getDateTimeAsEpoch()

    // 2. Check if user is even connected to a Card
    const isChatJoined = chatRef !== undefined
    if (!isChatJoined)
    {
      callback && callback({ success: false, message: 'You are not currently connected to a Card.' })
      return
    }

    // 3. Check Card (still) exists within Card storage
    //     Note: Assumed to be populated
    //     Note: If not present - Card was never available or has since been removed
    const isCardAvail = this.appConfig?.storage?.Cards?.find(doc => {
      const docIdNormalized = normalizeSnowflakeId(doc._id)
      return docIdNormalized === cardId
    })
    // Performing check
    if (!isCardAvail)
    {
      callback && callback({ success: false, message: 'Card within locals storage is no-longer available.' })
      return
    }

    // 4. Determine user is in good status (not muted, not banned).
    //     Banned users should not be reaching this logic as they should
    //     have undefined locals but adding the check here just in case.
    
    // Search Chat Meta lists
    const suspensionRef = chatRef?.meta?.member_statuses?.suspended?.find(sus => normalizeSnowflakeId(sus.uuid) === normalizeSnowflakeId(userRef?._id))
    const muteRef       = chatRef?.meta?.member_statuses?.muted?.find(mute => normalizeSnowflakeId(mute.uuid) === normalizeSnowflakeId(userRef?._id))
    // Check against found references if found
    const isSuspended   = suspensionRef?.expiration === -1 || suspensionRef?.expiration >= currentTime
    const isMuted       = muteRef?.expiration       === -1 || muteRef?.expiration >= currentTime
    // Overall check
    const isNotPermitted = isSuspended || isMuted
    if (isNotPermitted)
    {
      callback && callback({ success: false, message: 'Your communication permissions have been restricted. Rejecting send...' })
      return
    }

    // 5. Checking if message meets community standards
    const automodLevel = cardRef?.preferences?.at(-1)?.content?.safety?.automodLevel
    const linkPolicy = cardRef?.preferences?.at(-1)?.content?.safety?.linkPolicy
    const { ok, cleaned } = detectAndSanitize({ text: message, maxLen: 100, automodLevel, linkPolicy })
    if (!ok) {
      callback && callback({ success: false, message: 'Message does not meet community and/or configured Cards standards.' })
      return
    }
    message = cleaned // ensuring filtered (or not) message prevails given community/card standards

    // 6. Validate chat preferences (access, mode, slow-seconds)
    const chatPrefs = cardRef?.preferences?.at(-1)?.content?.chat
    const chatAccess = chatPrefs?.access || 'open'
    const chatMode = chatPrefs?.mode || 'normal'
    const slowSeconds = chatPrefs?.slowSeconds || 0

    // 6a. Access control validation
    if (chatAccess === 'self') {
      const cardPosterUuid = normalizeSnowflakeId(cardRef?.meta?.poster?.uuid)
      const selfUuid = normalizeSnowflakeId(userRef?._id)
      if (cardPosterUuid !== selfUuid) {
        callback && callback({ success: false, message: 'Chat access restricted to card owner only.' })
        return
      }
    } else if (chatAccess === 'verified') {
      // TODO: Implement verified email check when available
      // For now, allow all users (verified access not yet implemented)
      // const isVerified = userRef?.secured?.credentials?.email?.verified || false
      // if (!isVerified) {
      //   callback && callback({ success: false, message: 'Chat access requires verified email.' })
      //   return
      // }
    }
    // 'open' access allows anyone to chat (no validation needed)

    // 6b. Chat mode validation
    if (chatMode === 'emote') {
      // In emote mode, only allow messages that appear to be emotes
      // Basic check: message should contain only emotes, spaces, and punctuation
      const emoteRegex = /^[\p{Emoji}\p{Emoji_Component}\p{Emoji_Modifier}\p{Emoji_Modifier_Base}\s\.,!?\-]+$/u
      if (!emoteRegex.test(message)) {
        callback && callback({ success: false, message: 'Chat mode restricted to emotes only.' })
        return
      }
    } else if (chatMode === 'silent') {
      // Silent mode blocks all messages
      callback && callback({ success: false, message: 'Chat is currently in silent mode.' })
      return
    }
    // 'normal' and 'slow' modes allow all content (additional slow check below)

    // 6c. Slow mode timing validation
    if (slowSeconds > 0) {
      // Check if user has sent a message recently within the slow period
      const lastMessageTime = socket?.locals?.meta?.lastMessageEpoch

      if (lastMessageTime && (currentTime - lastMessageTime) < (slowSeconds * 1000)) {
        const remainingSeconds = Math.ceil(((slowSeconds * 1000) - (currentTime - lastMessageTime)) / 1000)
        callback && callback({ success: false, message: `Slow mode active. Please wait ${remainingSeconds} seconds before sending another message.` })
        return
      }
    }

    // 7. Crypto: Fetch Snowflake ID for Message
    const CRYPTO_COMPOSED_URI = 'http://' + process.env.API_CRYPTO_ADDR + ':' + process.env.API_CRYPTO_PORT
    const REQ_HDR = {
      headers: {
        context: 'snowflake',
        'ms-secure-key': process.env.API_MS_SECURE_KEY
      }
    }
    let snowflakeID
    try {
      // assigning initial request return
      snowflakeID = await axios.post(CRYPTO_COMPOSED_URI + '/api/v1/crypto/generate', undefined, REQ_HDR)
      // parsing only information needed
      snowflakeID = snowflakeID?.data['PubSub Response']?.payload?.snowflake
    } catch (_) {
      callback && callback({ success: false, message: 'Something went wrong with internal processing! Try again later!' })
      return
    }

    // 8. Add the message to the messages list
    const messageObj = {
      _id: snowflakeID,

      meta: {
        postedEpoch: currentTime,

        poster: {
          uuid: normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.uuid),
          suid: normalizeSnowflakeId(socket?.locals?.authentication?.ajwtData?.ids?.suid)
        }
      },

      contents: {
        text: message, 
        // attachments: [] // TODO: Implement attachments later 
      }
    }
    chatRef.messages.push(messageObj)

    // 9. Update socket locals last message epoch
    socket.locals.meta.lastMessageEpoch = currentTime

    // 10. Emit data to everyone in the room of new message
    this.appConfig.drivers.socket.to(cardId).emit('create#message-ack', { data: messageObj })

    // 11. Respond with ack
    callback && callback({ success: true, message: 'Message sent!' })
  }

  /**
   * Handles message deletion (redaction) for moderation purposes
   * 
   * Validates moderator permissions, checks message ownership and permission levels,
   * removes message from chat, logs the action, and notifies all users in the room.
   * 
   * Socket Event: `delete#message`
   * 
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Message deletion data
   * @param {string} data.messageId - Message ID (muid) to delete
   * @param {string} [data.reason] - Optional reason for deletion
   * @param {Function} callback - Callback function for response
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Reads from: socket.locals.references, this.appConfig.storage.Cards, this.appConfig.storage.Chats, this.appConfig.storage.Users
   * - Writes to: chatRef.messages (removes message), chatRef.logs (adds moderation log)
   * - Emits socket events: 'delete#message-ack' to all users in the Card room
   * 
   * @throws {callback} { success: false, message: string } - Validation failed or insufficient permissions
   * @throws {callback} { success: true, message: string } - Success
   * 
   * @note
   * - Only usable by moderators (community masters, card owners, card moderators)
   * - Cannot delete messages from users with equal or higher permission levels
   * - Cannot delete messages from card owners (OPs)
   * - Logs deletion action with actor, target, reason, and timestamp
   * - Stores original message contents in log for audit purposes
   */
  handle_RedactMessage(socket, data, callback)
  {
    // 0. Parse Request
    const {
      messageId,
      reason
    } = data

    // 1. Define useful variables
    const cardRef       = socket?.locals?.references?.db?.cardDocRef
    const chatRef       = socket?.locals?.references?.chat?.chatRef
    const cardId        = cardRef?._id
    const selfUserRef   = socket?.locals?.references?.db?.userDocRef
    const selfId        = selfUserRef._id
    const selfPermLevel = selfUserRef?.status?.permissions?.at(-1)?.level
    // Retrieve clock in prep of checking against time
    const psClock     = new PubSubClock_t(this.appConfig)
    const currentTime = psClock.getDateTimeAsEpoch()

    // INPUT VALIDATION START
    // Check Card (still) exists within Card storage
    //     Note: Assumed to be populated
    //     Note: If not present - Card was never available or has since been removed
    const isCardAvail = this.appConfig?.storage?.Cards?.some(doc => doc?._id === cardId) // document found
    if (!isCardAvail)
    {
      callback && callback({ success: false, message: 'Card within locals storage is no-longer available.' })
      return
    }

    // Determine permission flags
    const isCommunityMaster = selfPermLevel > 0                                                                      // pubsub staff
    const isCardOwner       = normalizeSnowflakeId(selfId) === normalizeSnowflakeId(cardRef?.meta?.poster?.uuid)     // id matches card poster id
    const modRef            = chatRef?.meta?.member_statuses?.moderator.find(mute => mute.uuid === selfUserRef?._id) // locate mod object
    const isCardModerator   = modRef?.expiration === -1 || modRef?.expiration >= currentTime                         // is valid card moderator

    // Perform valid request check
    const isNotValidPermissions = !(isCommunityMaster || isCardOwner || isCardModerator)
    if (isNotValidPermissions)
    {
      callback && callback({ success: false, message: 'You do not have valid permissions to perform this action.' })
      return
    }
    // INPUT VALIDATION END

    // Find the message
    const messageIndex = chatRef.messages.findIndex(msg => msg?._id === messageId)

    // Preventing bad message ref
    if (messageIndex === -1)
    {
      callback && callback({ success: false, message: 'Specified message could not be found.' })
      return
    }

    // Useful Variables
    const messagePosterUuid = chatRef.messages[messageIndex]?.meta?.poster?.uuid
    const foundUserDoc      = this.appConfig.storage.Users.find(doc => doc?._id === messagePosterUuid)

    // Poster is OP Check (1)
    const messagePosterIsOP = messagePosterUuid === normalizeSnowflakeId(cardRef?.meta?.poster?.uuid)

    // Permissions Delta Check (2)
    const messageUserPermLevel            = foundUserDoc?.status?.permissions.at(-1).level
    const isUserPermEqualOrHigherThanSelf = messageUserPermLevel >= selfPermLevel

    // Perform Prevention
    if (isUserPermEqualOrHigherThanSelf || messagePosterIsOP)
    {
      callback && callback({ success: false, message: 'You do not have valid permissions to perform this action.' })
      return
    }

    // Prepping log object
    const log = {
      action: 'DELETE MESSAGE',
      reason: reason || 'Reason not specified.', // (optional)
      target: {
        uuid: chatRef.messages[messageIndex]?.meta?.poster?.uuid, // user who posted the message
        muid: messageId                       // action applied against message
      },
      actor: {
        uuid: socket?.locals?.authentication?.ajwtData?.ids?.uuid,
        suid: socket?.locals?.authentication?.ajwtData?.ids?.suid
      },
      dateEpoch: psClock.getDateTimeAsEpoch(),
      original_contents: chatRef?.messages[messageIndex]?.contents
    }
    // Push the log
    chatRef.logs.push(log)

    // Remove from chat object
    chatRef.messages.splice(messageIndex, 1)

    // Emit to people of the update
    this?.io?.to(cardId)?.emit('delete#message-ack', { data: { messageId } })

    // Ack the moderation command
    callback && callback({ success: true, message: 'Message deletion acknoledged.' })
  }

  /**
   * Fetches a message by its ID and card ID
   * 
   * Retrieves a specific message from a chat room by message ID and card ID.
   * Primarily used for moderation purposes to review message content.
   * 
   * Socket Event: `fetch#message`
   * 
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Message fetch data
   * @param {string} data.muid - Message ID to fetch
   * @param {string} data.cuid - Card ID (chat room) where message exists
   * @param {Function} callback - Callback function for response
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Reads from: this.appConfig.storage.Chats
   * 
   * @throws {callback} { success: false, message: string } - Validation failed or message not found
   * @throws {callback} { success: true, message: Object, cardId: string } - Success
   * 
   * @note
   * - Requires both muid and cuid parameters
   * - Returns full message object including metadata and contents
   */
  handle_FetchMessage(socket, data, callback)
  {
    // 0. Parse Request
    const { muid, cuid } = data
    const selfUserRef = socket?.locals?.references?.db?.userDocRef
    const selfId = normalizeSnowflakeId(selfUserRef?._id)
    const selfPermLevel = selfUserRef?.status?.permissions?.at(-1)?.level || 0

    // 1. Validate input
    if (!muid) {
      callback && callback({ success: false, message: 'Message ID (muid) is required.' })
      return
    }
    if (!cuid) {
      callback && callback({ success: false, message: 'Card ID (cuid) is required.' })
      return
    }
    if (!selfId) {
      callback && callback({ success: false, message: 'You do not have valid permissions to perform this action.' })
      return
    }

    // 2. Find the specific chat by card ID
    const chat = this.appConfig.storage.Chats?.find(chat => chat.meta?.cardRef === cuid)
    if (!chat) {
      callback && callback({ success: false, message: 'Chat not found for the specified card.' })
      return
    }

    const cardRef = this.appConfig.storage.Cards?.find(card => normalizeSnowflakeId(card?._id) === normalizeSnowflakeId(cuid))
    const psClock = new PubSubClock_t(this.appConfig)
    const currentTime = psClock.getDateTimeAsEpoch()

    const isConnectedToRequestedChat = socket?.rooms?.has(cuid)
      || normalizeSnowflakeId(socket?.locals?.references?.db?.cardDocRef?._id) === normalizeSnowflakeId(cuid)
    const isCommunityMaster = selfPermLevel > 0
    const isCardOwner = normalizeSnowflakeId(cardRef?.meta?.poster?.uuid) === selfId
    const modRef = chat?.meta?.member_statuses?.moderator?.find(mod => normalizeSnowflakeId(mod?.uuid) === selfId)
    const isCardModerator = modRef?.expiration === -1 || modRef?.expiration >= currentTime

    if (!(isConnectedToRequestedChat || isCommunityMaster || isCardOwner || isCardModerator)) {
      callback && callback({ success: false, message: 'You do not have valid permissions to perform this action.' })
      return
    }

    // 3. Find the message within this chat
    const foundMessage = chat.messages?.find(msg => normalizeSnowflakeId(msg._id) === normalizeSnowflakeId(muid))
    if (!foundMessage) {
      callback && callback({ success: false, message: 'Message not found in the specified chat.' })
      return
    }

    // 4. Return the message data
    callback && callback({
      success: true,
      message: foundMessage,
      cardId: cuid
    })
  }

  /**
   * Handles user moderation actions within a chat room
   * 
   * Applies moderation actions (mute, suspend, mod) to users in a chat room.
   * Supports adding/removing users from mute, suspend, and moderator lists with
   * expiration timestamps. Logs all actions for audit purposes.
   * 
   * Socket Event: `moderate#user`
   * 
   * @param {Object} socket - Socket.IO socket object
   * @param {Object} data - Moderation action data
   * @param {string} data.targetUUID - UUID of user to apply action to
   * @param {string} data.action - Action type: 'MUTE', 'UNMUTE', 'SUSPEND', 'UNSUSPEND', 'MOD', 'UNMOD'
   * @param {number} data.expiration - Expiration timestamp (-1 for infinite, n>0 for future time)
   * @param {string} [data.reason] - Optional reason for the action
   * @param {Function} callback - Callback function for response
   * 
   * @returns {void}
   * 
   * @sideeffects
   * - Reads from: socket.locals.references, this.appConfig.storage.Cards, this.appConfig.storage.Chats, this.appConfig.storage.Users
   * - Writes to: chatRef.meta.member_statuses (muted, suspended, moderator arrays), chatRef.logs
   * - Emits socket events: 'moderate#user-ack' to all users in the Card room
   * - Disconnects sockets: Removes suspended users from room (for SUSPEND action)
   * 
   * @throws {callback} { success: false, message: string } - Validation failed or insufficient permissions
   * @throws {callback} { success: true, message: string } - Success
   * 
   * @note
   * - Only usable by moderators (community masters, card owners, card moderators)
   * - Cannot moderate card owners (OPs)
   * - Actions: MUTE (cannot send messages), SUSPEND (auto-kick, cannot rejoin), MOD (can moderate others)
   * - Expiration: -1 for infinite, n>0 for future timestamp
   * - SUSPEND action automatically disconnects user from room
   * - Logs all actions with actor, target, action, expiration, and reason
   */
  handle_UpdateUser(socket, data, callback)
  {
    // 0. Parse Request
    const {
      // Specifies the user to apply action to
      targetUUID=undefined,

      // 0 | add/rem user to mute list  (cannot send messages anymore)      (nerf)
      // 1 | add/rem user to ban  list  (auto kick - cannot join back)      (nerf)
      // 2 | add/rem user to mod  list  (can perform moderation on others)  (buff)
      action=undefined,

      // -1 (infinite), n>0, some time in the future
      expiration=-1,

      // (optional) Description for the action being taken
      reason=undefined
    } = data

    // 1. Define useful variables
    const cardRef     = socket?.locals?.references?.db?.cardDocRef
    const opUUID      = normalizeSnowflakeId(cardRef?.meta?.poster?.uuid, 'string')
    const chatRef     = socket?.locals?.references?.chat?.chatRef
    const cardId      = cardRef?._id
    const selfUserRef = socket?.locals?.references?.db?.userDocRef
    const selfId      = selfUserRef?._id
    // Retrieve clock in prep of checking against time
    const psClock = new PubSubClock_t(this?.appConfig)
    const currentTime = psClock?.getDateTimeAsEpoch()

    const isValidRequest = () => {
      const validActions = ['MOD', 'UNMOD', 'SUSPEND', 'UNSUSPEND', 'MUTE', 'UNMUTE']

      // is valid target
      if (targetUUID === undefined) return false
      if (targetUUID === opUUID) return false

      // is valid action
      if (!validActions.includes(action)) return false

      // valid expiration range
      if (!(expiration === -1 || expiration > 0)) return false
      return true
    }

    if (!isValidRequest())
    {
      callback && callback({ success: false, message: 'Malformed request. Rejecting.' })
      return
    }



    // 2.) Check Card (still) exists within Card storage
    //     Note: Assumed to be populated
    //     Note: If not present - Card was never available or has since been removed
    const isCardAvail = this.appConfig?.storage?.Cards?.some(doc => doc?._id === cardId) // document found
    if (!isCardAvail)
    {
      callback && callback({ success: false, message: 'Card within locals storage is no-longer available.' })
      return
    }

    // 3.) Check specified user exists within the app
    const targetUserRef = this.appConfig.storage['Users'].find(user => normalizeSnowflakeId(user._id) === normalizeSnowflakeId(targetUUID))
    if (!targetUserRef)
    {
      callback && callback({ success: false, message: 'Specified User does not exist. Cannot ban.' })
      return
    }

    // 4.) Determine permission flags for user submitting the request
    const isCommunityMaster = selfUserRef?.status?.permissions?.at(-1)?.level > 0                                    // pubsub staff
    const isCardOwner       = normalizeSnowflakeId(selfId) === normalizeSnowflakeId(cardRef?.meta?.poster?.uuid)     // id matches card poster id
    const modRef            = chatRef?.meta?.member_statuses?.moderator?.find(mod => mod?.uuid === selfUserRef?._id) // locate mod object
    const isCardModerator   = modRef?.expiration === -1 || modRef?.expiration >= currentTime
    const isNotValidPerms   = !(isCommunityMaster || isCardOwner || isCardModerator)
    if (isNotValidPerms)
    {
      callback && callback({ success: false, message: 'You do not have valid permissions to perform this action.' })
      return
    }

    // 5.) Locate references
    const tgtMuteRef       = chatRef?.meta?.member_statuses?.muted    .find(mute => normalizeSnowflakeId(mute?.uuid) === normalizeSnowflakeId(targetUserRef?._id))
    const tgtSuspensionRef = chatRef?.meta?.member_statuses?.suspended.find(sus  => normalizeSnowflakeId(sus?.uuid)  === normalizeSnowflakeId(targetUserRef?._id))
    const tgtModeratorRef  = chatRef?.meta?.member_statuses?.moderator.find(mod  => normalizeSnowflakeId(mod?.uuid)  === normalizeSnowflakeId(targetUserRef?._id))

    // 6.) Prep logging
    const form =  {
      targetUUID,
      action,
      expiration,
      reason: reason || 'Not specified.'
    }
    const log = {
      form,
      actor: {
        uuid: socket?.locals?.authentication?.ajwtData?.ids?.uuid,
        suid: socket?.locals?.authentication?.ajwtData?.ids?.suid
      },
      dateEpoch: currentTime
    }

    // 7.) Apply moderation actions
    switch (action) {
    case 'MUTE':
    case 'MOD':
    case 'SUSPEND':
    {
      // Fetching key details
      const determinedRef        = (action === 'MUTE' && tgtMuteRef) || (action === 'MOD' && tgtModeratorRef) || (action === 'SUSPEND' && tgtSuspensionRef)
      const determinedMemStatKey = (action === 'MUTE' && 'muted')    || (action === 'MOD' && 'moderator')     || (action === 'SUSPEND' && 'suspended')
      
      // Push to state arrays
      if (determinedRef) {
        determinedRef.expiration = expiration
      } else {
        // Push
        chatRef?.meta?.member_statuses?.[determinedMemStatKey]?.push({
          uuid: targetUUID,
          expiration
        })
      }

      // EMIT UPDATE TO ROOM
      this?.appConfig?.drivers?.socket?.to(cardId).emit('moderate#user-ack', { data: { form } })

      // If suspension - disconnect found socket
      if (action === 'SUSPEND') {
        // Locate the suspended users socket
        const users = getSocketObjectsInRoom(cardId)
        const userSocketToDisconnect = users?.find(socket => normalizeSnowflakeId(socket?.locals?.references?.db?.userDocRef?._id) === targetUUID)
        // Remove target UUID from the room
        userSocketToDisconnect?.leave(cardId)
      }

      break
    }
    case 'UNMUTE':
    case 'UNMOD':
    case 'UNSUSPEND':
    {
      // Fetching key details
      const determinedRef        = (action === 'UNMUTE' && tgtMuteRef) || (action === 'UNMOD' && tgtModeratorRef) || (action === 'UNSUSPEND' && tgtSuspensionRef)
      const determinedAntonym    = (action === 'UNMUTE' && 'muted')    || (action === 'UNMOD' && 'modded')        || (action === 'UNSUSPEND' && 'suspended')
      const determinedMemStatKey = (action === 'UNMUTE' && 'muted')    || (action === 'UNMOD' && 'moderator')     || (action === 'UNSUSPEND' && 'suspended')
      
      // How can you un<action> someone who is not <action>ed???
      if (!determinedRef) { return callback && callback({ success: false, message: `Specified user is not ${determinedAntonym}.` }) }

      // Remove the mute from the array
      const actionIndex = chatRef?.meta?.member_statuses?.[determinedMemStatKey]?.findIndex(mod => mod?.uuid === targetUserRef?._id)
      chatRef?.meta?.member_statuses?.[determinedMemStatKey].splice(actionIndex, 1)

      // EMIT UPDATE TO ROOM
      this?.appConfig?.drivers?.socket?.to(cardId).emit('moderate#user-ack', { data: { form } })

      break
    }
    }

    // Push the crafted log
    chatRef?.logs?.push(log)

    // 7.) Respond with ack
    callback && callback({ success: true, message: 'User update has been applied!' })
  }
}
