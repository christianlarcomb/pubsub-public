// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { sendMailViaGraph } from './OutlookGraphClient_t.js'

export async function sendNotificationEmail(toEmail, subject, text)
{
  const fromUpn = process.env.API_MAIL_SENDER_NOTIFICATIONS || 'no-reply.notifications.dev@pubsubllc.com'
  await sendMailViaGraph({ fromUpn, to: toEmail, subject, text })
}

