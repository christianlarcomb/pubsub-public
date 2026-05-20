// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import axios from 'axios'

export async function getGraphAccessToken()
{
  const {
    API_ENTRA_TENANT_ID,
    API_ENTRA_CLIENT_ID,
    API_ENTRA_CLIENT_SECRET
  } = process.env

  const url = `https://login.microsoftonline.com/${API_ENTRA_TENANT_ID}/oauth2/v2.0/token`
  const params = new URLSearchParams()
  params.append('client_id', API_ENTRA_CLIENT_ID)
  params.append('client_secret', API_ENTRA_CLIENT_SECRET)
  params.append('scope', 'https://graph.microsoft.com/.default')
  params.append('grant_type', 'client_credentials')

  try {
    const resp = await axios.post(url, params)
    return resp?.data?.access_token
  } catch (err) {
    console.error('[OutlookGraphClient] Failed to get access token:')
    // Debug only: provider responses can be verbose; uncomment temporarily when troubleshooting.
    // console.error('[OutlookGraphClient] Token endpoint response:', err?.response?.data)
    throw err
  }
}

export async function sendMailViaGraph({ fromUpn, to, subject, text, html, attachments = [] })
{
  const token = await getGraphAccessToken()
  const url = `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(fromUpn)}/sendMail`
  
  const body = html 
    ? { contentType: 'HTML', content: html }
    : { contentType: 'Text', content: text }

  const payload = {
    message: {
      subject,
      body,
      toRecipients: [{ emailAddress: { address: to } }],
      attachments
    },
    saveToSentItems: true
  }
  
  try {
    await axios.post(url, payload, { headers: { Authorization: `Bearer ${token}` } })
  } catch (err) {
    if (err?.response?.status === 403) {
      console.error(`[OutlookGraphClient] 403 Forbidden sending as ${fromUpn}. Check Exchange ApplicationAccessPolicy or 'Mail.Send' permissions.`)
    } else {
      console.error(`[OutlookGraphClient] Failed to send email from ${fromUpn}:`)
      // Debug only: provider responses can be verbose; uncomment temporarily when troubleshooting.
      // console.error('[OutlookGraphClient] SendMail response:', err?.response?.data)
    }
    throw err
  }
}
