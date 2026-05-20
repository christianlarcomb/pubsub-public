// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { sendMailViaGraph } from './OutlookGraphClient_t.js'

export async function sendEnableEmail2FAEmail(toEmail, code)
{
  const fromUpn = process.env.API_MAIL_SENDER_SECURITY || 'no-reply.security.dev@pubsubllc.com'
  const subject = 'PubSub Guard | Enable Email Two-Factor Authentication (2FA)'
  
  /*
    Brand Palette Reference:
    textino:        #ffffff (Text)
    deepSpaceBay:   #0f0f0f (Backgrounds)
    liteSpaceBay:   #141414 (Footer Background)
    atmosphericBay: #1E1E1E (Boxes/Cards)
    ashBay:         #363636 (Lines/Accents)
  */

  // Base64 PNG logo provided by user
  const logoBase64Bytes = `iVBORw0KGgoAAAANSUhEUgAAAO4AAACGCAYAAADaSbYVAAABgWlDQ1BzUkdCIElFQzYxOTY2LTIuMQAAKJF1kd8rg1EYxz/baGKLorhwsTSuECNxo2xplLRmyq+b7d0vtc3b+25puVVuV5S48euCv4Bb5VopIiXX3BI36PW822pL9pye83zO95zn6ZzngDWUUtJ63QCkM1kt6Pe6FhaXXPZXmmjHyTCOsKKrE4HADDXt8x6LGW/7zFq1z/1rTdGYroClQXhcUbWs8JTwzHpWNXlHuE1JhqPCZ8K9mlxQ+M7UIyV+MTlR4m+TtVDQB9YWYVeiiiNVrCS1tLC8HHc6lVPK9zFf4ohl5uckdol3ohPEjxcX00ziY4RBxmQeoQ8P/bKiRv5AMX+WNclVZFbJo7FKgiRZekXNSfWYxLjoMRkp8mb///ZVjw95StUdXqh/Noz3brBvw0/BML6ODOPnGGxPcJmp5K8dwuiH6IWK5j6A5k04v6pokV242IKORzWshYuSTdwaj8PbKTgXofUGGpdLPSvvc/IAoQ35qmvY24ceOd+88gtzFGfrLZ+OrgAAAAlwSFlzAAALEwAACxMBAJqcGAAABgBJREFUeJzt3UmIXFUUgOH/ViqdqNGOwXkKMQ7BCQRBxY24E1RQN2bhRhBXIiE4EERwwJ24FFFcuHAjiIogKoLEYaGIAyIimGjEWZwSjaaTHBevOynbVkmsd1+d1/8HRUgt6tw09edV1at+t0REoAOxEXiklLIdICJuADYBaztd1X4/AUeVUvYARMQS4HtgZaer2u8T4P5SymMAEXE4cCPwQKermmwvAleUUmbm7hh0uBhJB8lwpYQMV0rIcKWEDFdKyHClhAxXSshwpYQMV0rIcKWEDFdKyHClhAxXSshwpYQMV0rIcKWEhl0vQGrJb8AOYE/luUcAh9DyQdFw1VcvA48BX1SeuwG4EljR5hDDVV99B7xXStlac2hEfEOFo7zhqq8GwDAiaj/Hq3xuZLjqq2OBC4ATK889gQpdGa766vLZWy95OkhKyCOuNPmmgKMjYt91lQ1XmnxrgDsY+bTacKXJtxq4efQO3+NKCXnE7Z8lwNkRsXf274PZ+9Qjhts/hwFPLnCfesRw+2cAnNH1ItSuGuEGzadhuyrMGlWApfif02K1G5ihef51aUjzPCzjftC2zdDsifpWhVmjDgfOBU6rPFeT4VPgfZpf7evSGpqvXh4yzgetEe5O4IVSyoYKs/aJiDXAnRjuYrUZuK/2bwfNFxHraTbtHmu4ng6SEqpxxB0A0xGxtsKsUSfRXI1Ai9MRwCkR0fXB6VhaOB1XI9zlwMXAPRVmjToMOKfyTE2O82muRvFrx+tYTfN5y1jVCHcpsG72JtWydvbWS12/jJB0EAxXSshwpYQMV0rIcKWEDFdKyHClhAxXSshwpYQMV0rIcKWEDFdKyHClhAxXSshwpYQMV0rIcKWEDFdKyHClhGpcc2o38CXwcYVZNWyj+TdJnakR7u/AG8CDFWbVsI3626lIf1Ej3D3A16WUNyvMkhYF3+NKCRmulJDhSgkZrpTQEPio5RnbgW9bntGln4EtNPsA6799TvMzm7MX+IH2n4e9UiLiupZnzABbSinvtDynExFxKnAWsKLrtSSxA/iwlLIFICKGNHv8nN/pqiRJkv6mRMTqrheRzI/A9lJKwES+VJ4BnhpZXwGuodnudBL4UvnAfQ1sLqXsnbtjCNzb3XpSegJ4hearnNA84W4CTu5qQfNsB56m+cYaNGcObqeFzZUP0ufAwzQf6AEso9n4/PbOVjT5Xgdeo/kgD2jCvb6z5eT0Ls0Pci7caeBUJmcT5Z8WuO90YGXthfyDpTQ/szkDYBVufP5vtgFl9A7P40oJGa6UkOFKCRmulJDhSgkZrpSQ4UoJGa6UkOFKCRmulJDhSgkZrpSQ4UoJGa6UkOFKCdXYgkTqwhfAJ8BvleeuA06i5bYMV331NvAoTcA1bQSuouVLGRmu+up74INSytaaQyPiW/ZfNqg1vseVEurTEXcr8NLsn216Ffij5Rn6/y4Abo2Iha7B1aZLgOVtD+lTuF8Bz9Jsot2mnbjdSAZnAqup8LJ1nkOBqbaH9Cnc3TTXO/6x64VoIiybvfVSn8KdAlZFxHEtz/kF2Dl3wXGpginguIjY90qvT+GuA+5i4esKj9NDwHM0L5mlGs4DHgf2HSz6FO5K6mxj8Rz9+rlp8q0CLh29w9NBUkIeOfpnClgfEXP7zAyo8Cmn6jLc/lkO3M3+90OFCucVVZfh9s+AZhMy9ZjvcaWEPOKqrzYDzwDfdbyOi4H1jHmbU8NVX30KPA981vE6lgBXj/tBDVd9tRv4vZRS+xfp/yIi/mDkixPjMgQ+HveDzjOg2YH86JbnSKOmgTUR0fXB6XhaOEAOgWvH/aDzrKB5qXBby3OkUZcB5wK7Ol7HNHDkuB90WEr5YNwPOioipoGL2pwhLeBIWghmUng6SEpoGBG3tDxjOXBhyzOkRWUIbGp5xgC/cieN1RA4putFSDowvseVEjJcKSHDlRIyXCkhw5USMlwpIcOVEjJcKSHDlRIyXCkhw5USMlwpIcOVEjJcKSHDlRIyXCkhw5USMlwpIcOVEjJcKSHDlRIyXCkhw5US+hNnwvq6dKWjXwAAAABJRU5ErkJggg==`

  const attachments = [
    {
      '@odata.type': '#microsoft.graph.fileAttachment',
      name: 'pubsub-logo.png',
      contentType: 'image/png',
      contentBytes: logoBase64Bytes,
      isInline: true,
      contentId: 'pubsub-logo'
    }
  ]

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Enable Email 2FA</title>
    </head>
    <body style="margin: 0; padding: 0; font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #ffffff;">
      <!-- Outer wrapper div with "Northern Lights" top gradient -->
      <!-- Layered radial gradients to create wide ovals/bits. Fallback to #0f0f0f. -->
      <div style="background-color: #0f0f0f; background-image: radial-gradient(ellipse 100% 60% at 50% -35%, #2b1055 0%, transparent 80%), radial-gradient(circle at 20% -5%, #003366 0%, transparent 50%), radial-gradient(circle at 80% -5%, #3a0ca3 0%, transparent 50%); width: 100%; height: 100%;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; text-align: center;">
          <tr>
            <!-- Generous padding top/bottom creates the 'centered' look reliably -->
            <td align="center" style="padding: 50px 0;">
            
            <!-- Main Container (Solid Card) -->
            <table
                role="presentation" 
                width="100%" 
                cellspacing="0" 
                cellpadding="0" 
                border="0" 
                style="
                max-width: 550px; 
                background-color: #101010D0;
                backdrop-filter: blur(150px);
                margin: 0 auto; 
                border: 1px solid #363636; 
                border-radius: 0;" 
                align="center"
            >
              
              <!-- Logo Area -->
              <tr>
                <td style="padding: 40px 30px 20px; text-align: center;">
                  <!-- Use CID reference to attached inline image -->
                  <img src="cid:pubsub-logo" alt="PubSub" width="75" style="display: block; margin: 5px 0; max-width: 100%; height: auto;" border="0">
                </td>
              </tr>

              <!-- Content -->
              <tr>
                <td style="padding: 10px 30px 20px; text-align: left;">
                  <h2 style="margin: 0 0 12px; color: #ffffff; font-size: 22px; font-weight: 500; letter-spacing: 0.3px;">PubSub Guard | Enable Email Two-Factor Authentication (2FA)</h2>
                  
                  <p style="margin: 0 0 30px; color:#798191; font-size: 14px; line-height: 1.4;">
                    You have requested to enable Two-Factor Authentication (2FA) using your email address. This login security mechanism ensures that only you can access your account, even if someone else knows your password.
                  </p>
                  <p style="margin: 0 0 30px; color:#798191; font-size: 14px; line-height: 1.4;">
                    Please enter the verification code below in the application to complete the setup.
                  </p>

                  <!-- Code Box (deepSpaceBay #0f0f0f) -->
                  <div style="background-color: #0f0f0f; border: 1px solid #363636; padding: 18px; margin-bottom: 0px; display: inline-block;">
                    <span style="font-family: 'SF Mono', 'Consolas', 'Monaco', monospace; font-size: 23px; color: #ffffff; letter-spacing: 8px; font-weight: 700;">${code}</span>
                  </div>

                  <p style="margin-top: 10px; margin-left: 5px; color: #6b7280; font-size: 13px; opacity: 0.6;">
                    * This code expires in 5 minutes.
                  </p>
                </td>
              </tr>
              
              <!-- Footer (liteSpaceBay #141414) -->
              <tr>
                <td style="padding: 10px; background-color: #141414; text-align: center;">
                  <p style="margin: 0; color: #4b5563; font-size: 11px; letter-spacing: 0.5px;">
                    ${process.env.ORG_NAME || 'PubSub Global Inc.'} | ${process.env.ORG_SECURITY_TEAM_NAME || 'Security Team'}
                  </p>
                </td>
              </tr>

            </table>
            <!-- End Main Container -->

          </td>
        </tr>
      </table>
      </div>
    </body>
    </html>
  `

  const text = `PubSub Guard | Enable Email 2FA\n\nYour verification code is: ${code}\n\nThis login security mechanism ensures that only you can access your account.\n\nThis code expires in 5 minutes.`
  
  await sendMailViaGraph({ fromUpn, to: toEmail, subject, text, html, attachments })
}

