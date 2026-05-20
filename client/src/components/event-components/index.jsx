// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import ee from 'event-emitter'

const emitter = new ee()

/* Leveraged by other components */
const emitNotificationEvent = (title, message, icon, color) => emitter.emit('notification.event', title, message, icon, color)
const emitContextMenuEvent = (contextMenuState) => emitter.emit('context_menu.event', contextMenuState)

const emitModalPushEvent = (modalJSX, showCloseIndicator = true) => emitter.emit('modal.event.push', modalJSX, showCloseIndicator)
const emitModalPopEvent = () => emitter.emit('modal.event.pop')
const emitModalPopAllEvent = () => emitter.emit('modal.event.pop_all')
const emitContentFeedInvalidateEvent = () => emitter.emit('content.feed.invalidate')

export {
  emitter,
  emitNotificationEvent,
  emitContextMenuEvent,

  emitModalPushEvent,
  emitModalPopEvent,
  emitModalPopAllEvent,
  emitContentFeedInvalidateEvent
}
