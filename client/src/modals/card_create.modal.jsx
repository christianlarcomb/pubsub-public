// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useState } from 'react'
import styled, { ThemeContext } from 'styled-components'
import axios from 'axios'

/* State Management */
import useUserReduxState from '../state_management/hooks/useUserReduxState.js'

/* Images for Modals */
import ErrorNotifySVG from '../assets/svgs/error.notify.svg?react'
import SuccessSVG from '../assets/svgs/check.svg?react'
import CardTypeSelector from '../components/core-components/card-type-selector.component.jsx'
import { UpgradeAccessOverlay } from '../components/core-components/upgrade_access_overlay.component.jsx'

/* Component Imports */
import Button from '../components/core-components/button.component.jsx'
import Card from '../components/core-components/card.component.jsx'
import Field from '../components/core-components/field.component.jsx'
import ImageSelector from '../components/core-components/imageselector.component.jsx'
import DotColorPicker from '../components/core-components/dot-colorpicker.component.jsx'
import ToggleCard from '../components/core-components/toggle-card.component.jsx'
import AccessSelection from '../components/core-components/access_selector.component.jsx'
import { emitNotificationEvent, emitModalPopAllEvent, emitCardsFeedInvalidateEvent } from '../components/event-components/index.jsx'

/* Useful Functions */
import { getCookie } from '../scripts/authCookies.js'
import { buildApiUrl } from '../scripts/buildServiceUrl.js'
import Slider from '../components/core-components/slider.component.jsx'
import Dropdown from '../components/core-components/dropdown.component.jsx'

import ShieldIcon from '../assets/svgs/shield-solid.svg?react'
const CardInfoPanelContainer = styled.div`
  height: calc(100vh - 200px);
  width: 630px;
  overflow: hidden;
`

const defaultPrefs = {
  accessLevel: 0,
  language: 'en',
  visibility: 'public',
  type: 'chat',
  duration: 24, // in hours

  capacity: { max: 2, overflow: 'block' },

  chat: {
    access: 'open',
    mode: 'normal',
    slowSeconds: 0,
    followerAgeHours: 0
  },

  safety: {
    isNSFW: false,
    automodLevel: 'minimum',
    linkPolicy: 'all'
  },

  monetization: {
    tips: { enabled: false },
    subscriptions: { enabled: false },
    payPerView: { enabled: false, cost: 0 },
    isSponsored: false
  },

  vod: { who: 'self' }
}

const LineDivide = styled.div`
  height: 1px;
  width: 100%;
  background-color: ${props=>props?.theme?.ashBay};
  margin: 25px 0;
`

export default
function CardCreateModal () {
  // Misc. Stuff
  const { userState } = useUserReduxState()
  const theme = useContext(ThemeContext)

  // Rendering State
  const [page, setPage] = useState(1)
  const [showMoreOptions, setShowMoreOptions] = useState(false)

  // Content Creation State
  const [title, setTitle] = useState('')
  const [description, setDesc] = useState('')
  const [blobURL, setImageBlobURL] = useState(undefined)
  const [imageFile, setImageFile] = useState(undefined)
  const [color, setColor] = useState(['#5843eb'])
  const [prefs, setPrefs] = useState(defaultPrefs)

  let sendAttemptIdx = 0

  const cardInfoPanel = () => (
    <CardInfoPanelContainer>
      {/* Top Navigation Menu */}
      <div style={{ height: 'auto', width: 'calc(100% - 59px)', display: 'flex', marginRight: 59 }}>
        <Button
          contents={<></>}
          sx={{
            padding: 8,
            height: '45px !important',
            width: '45px !important',
            visibility: (Math.floor(Math.random() * 2) === 1) ? 'visible' : 'hidden',
            '& > button': {
              height: '45px !important',
              width: '45px !important',
              borderRadius: '0 !important',
              fill: 'white',
              backgroundColor: `${theme?.liteSpaceBay + 'C8'} !important`,
              backdropFilter: 'blur(10px)',
              borderStyle: 'none',
              margin: 0
            }
          }}
          onClick={() => {
            if (sendAttemptIdx > 51) { return }

            let msg
            sendAttemptIdx++
            switch (sendAttemptIdx) {
            case 1: msg = 'chill'; break
            case 2: msg = 'chill...'; break
            case 3: msg = 'CHILL...'; break
            case 4: msg = '>:('; break
            case 10: msg = 'why do you keep doing this'; break
            case 11: msg = 'bro.'; break
            case 20: msg = 'no more.'; break
            case 21: msg = 'please.'; break
            default: msg = '...'
            }
            emitNotificationEvent('?', msg)
          }}
          tooltipContents={'🦉'}
        />
        <div style={{ 
          width: '100%', textAlign: 'center', color: theme?.textino, display: 'flex', 
          justifyContent: 'center', alignItems: 'center', marginBottom: 2, fontSize: 18
        }}>
          Card Creation
        </div>
      </div>
      {/* Contents */}
      <div style={{ display: 'flex', height: 'calc(100% - 60px)' }}>
        {/* Card Demonstration */}
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flexDirection: 'column' }}>
          <Card
            exampleMode
            data={{
              meta: {
                poster: { uuid: userState.uuid },
                expirationEpoch: -1
              },

              content: {
                text: {
                  title,
                  description
                },
                media: {
                  colors: { primaryColorHex: color && color[0] },
                  blobURL
                },
              },

              preferences: {
                content: prefs
              }
            }}
          />
          <div style={{ opacity: 0.2, marginTop: 6 }}>Preview</div>
        </div>

        {/* Input Controls */}
        <div style={{
          overflowX: 'hidden',
          overflowY: 'scroll',
          height: '100%',
          width: '100%',
          padding: '0 15px',
          color: theme?.textino,
          position: 'relative',
          zIndex: 1
        }}>
          {/* Content Information */}
          <section>
            <div style={{ fontSize: 18, fontWeight: 500, margin: '10px 0 5px 0' }}>Information</div>
            <div style={{ fontSize: 14, fontWeight: 500, marginBottom: -4 }}>Title</div>
            <Field
              required={true}
              initText={'Title...'}
              stateMirror={state => setTitle(state)}
              maxCharCount={50}
              regexCheck={/^(?!\s*$)(?!.*[\u200B-\u200F\u202A-\u202E\u2066-\u2069])(?!.*[\r\n])(?!.*\d{5,})(?!.*([!@#$%^&*_\-+=~])\1{4,})(?!.*(.)\2{7,})(?!.*\b\d{18,}\b)(?!.*(?:https?:\/\/|www\.|\b\S+@\S+\.\S+\b))(?!.*\s{3,})(?!.*[^\w\s]{10,})(?!(?:.*[#@]\w+){6,}.*$)(?!(?:.*\p{Extended_Pictographic}){10,}.*$)(?!(?:.*\p{M}){8,}.*$).{1,50}$/u}
            />
            <div style={{ fontSize: 14, fontWeight: 500, marginBottom: -4 }}>Description</div>
            <Field
              required={true}
              initText={'Description...'}
              maxCharCount={100}
              stateMirror={state => setDesc(state)}
              regexCheck={/^(?!\s*$)(?!.*[\u200B-\u200F\u202A-\u202E\u2066-\u2069])(?!.*[\r\n])(?!.*\d{5,})(?!.*([!@#$%^&*_\-+=~])\1{4,})(?!.*(.)\2{7,})(?!.*\b\d{18,}\b)(?!.*(?:https?:\/\/|www\.|\b\S+@\S+\.\S+\b))(?!.*\s{3,})(?!.*[^\w\s]{10,})(?!(?:.*[#@]\w+){6,}.*$)(?!(?:.*\p{Extended_Pictographic}){10,}.*$)(?!(?:.*\p{M}){8,}.*$).{1,125}$/u}
            />
          </section>

          <LineDivide theme={theme}/>

          {/* Content Personalization */}
          <section>
            <div style={{ fontSize: 18, fontWeight: 500, margin: '10px 0 5px 0' }}>Personalize</div>
            <div style={{ fontSize: 14, fontWeight: 500, margin: '10px 0 4px 0' }}>Image Selection</div>
            <ImageSelector
              stateMirror={state => {
                setImageBlobURL(state[0]?.preview)
                setImageFile(state[0])
              }}
              imagePreview={false}
              sx={{
                margin: 0,
                height: '80px',
                width: '100%',
                borderRadius: '0',
                backgroundColor: theme.atmosphericBay,
                div: {
                  borderRadius: '0',
                  backgroundColor: theme.atmosphericBay
                }
              }}
            />
            <div style={{ fontSize: 12, opacity: 0.3, marginTop: 4 }}>Note: Extensions supported are jpg, png, gif, and webp.</div>
            <div style={{ fontSize: 14, fontWeight: 500, margin: '10px 0 4px 0' }}>Color Selection</div>
            <DotColorPicker
              sx={{
                gridTemplateColumns: '1fr 1fr 1fr 1fr',
                button: { borderRadius: '0 !important' }
              }}
              stateMirror={state => setColor(state)}
              colorTuples={[
                [theme._p_purple],
                [theme._p_pink],
                [theme._p_clubhouse_green],
                [theme._p_tan],
                [theme._p_maroon],
                ['#ffffff'],
                [theme._p_salmon],
                [theme._p_mustard],
                [theme._p_red],
                [theme._s_maroon],
                [theme._p_gray]
              ]}
            />
          </section>

          <LineDivide theme={theme}/>

          {/* Content Preferences */}
          <section>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
              <h1 style={{ fontSize: 20 }}>{showMoreOptions && 'All '}Preferences</h1>

              <Button
                borderRadius={0}
                contents={showMoreOptions ? 'Hide More Options' : 'Show More Options'}
                backgroundColor={theme.liteSpaceBay}
                borderStyle='none'
                color={theme._p_purple}
                onClick={_ => setShowMoreOptions(p=>!p)}
              />
            </div>

            <div style={{ fontSize: 14, fontWeight: 500, margin: '10px 0 5px 0' }}>Content Type</div>
            <CardTypeSelector onSelect={type => setPrefs(p => ({ ...p, type }))} />

            <div style={{ height: 1, width: '100%', margin: '5px 0' }}/>

            <div style={{ fontSize: 14, fontWeight: 500, margin: '10px 0 5px 0' }}>Access</div>
            <AccessSelection
              accessLevel={prefs.accessLevel}
              restrictedLevel={userState.accessLevel}
              stateMirror={(accessLevel) => setPrefs(p => ({ ...p, accessLevel }))}
              displayIcons={true}
              sx={{
                gridTemplateColumns: '75px 75px 75px',
                gridTemplateRows: '75px 75px',
                gap: 4,
                '& > div > div > div:nth-child(1)': {
                  height: '75px',
                  width: '75px'
                }
              }}
            />
            <div style={{ fontSize: 12, opacity: 0.3, marginTop: 4, padding: '0 20px' }}>Note: You can restrict access only up to the access-level you currently possess. </div>

            <LineDivide theme={theme} style={{ width: '25%' }}/>

            <div style={{ fontSize: 14, fontWeight: 500, margin: '10px 0 4px 0' }}>Content Duration</div>
            <UpgradeAccessOverlay accessLevelRequired={0}>
              <Slider
                label={'Hours'}
                onSlide={duration => setPrefs(p => ({ ...p, duration }))}
                min={1}
                max={24}
                minLabel='1h'
                maxLabel='24h'
                defaultValue={24}
              />
            </UpgradeAccessOverlay>

            <div style={{ fontSize: 14, fontWeight: 500, margin: '10px 0 4px 0' }}>User Limit</div>
            <UpgradeAccessOverlay accessLevelRequired={0}>
              <Slider
                label={'Users'}
                onSlide={max => setPrefs(p => ({ ...p, capacity: { ...p.capacity, max } }))}
                min={2}
                max={(() => {
                  switch (userState.accessLevel)
                  {
                  case 0: return 50
                  case 1: return 100
                  case 2: return 1000
                  case 3: return 10000
                  case 4: return 100000
                  case 5: return 1000000
                  default: return 0
                  }
                })()}
                minLabel='2'
                maxLabel={(() => {
                  switch (userState.accessLevel)
                  {
                  case 0: return '50'
                  case 1: return '100'
                  case 2: return '1k'
                  case 3: return '10k'
                  case 4: return '100k'
                  case 5: return '1m'
                  default: return 'n/a'
                  }
                })()}
                defaultValue={20}
              />
            </UpgradeAccessOverlay>

            <div style={{ fontSize: 14, fontWeight: 500, margin: '10px 0 4px 0' }}>Language</div>
            <UpgradeAccessOverlay accessLevelRequired={0}>
              <Dropdown
                options={{
                  'en': 'English',
                  'es': 'Spanish',
                  'zh': 'Chinese (simplified)'
                }}
                onSelect={isoCode => setPrefs(p=>({...p, language: isoCode }))}
              />
            </UpgradeAccessOverlay>

            <div style={{ fontSize: 14, fontWeight: 500, margin: '10px 0 5px 0' }}>Transparency/Safety</div>
            <UpgradeAccessOverlay accessLevelRequired={0}>
              <ToggleCard
                text={'NSFW Content/Discussion'}
                stateMirror={isNSFW => setPrefs(p => ({ ...p, safety: { ...p.safety, isNSFW } }))}
                info={'Will this card contain NSFW content/conversation? If so, enable this. Failing to do so violates our TOS.'}
              />
            </UpgradeAccessOverlay>
            <UpgradeAccessOverlay accessLevelRequired={0}>
              <ToggleCard
                text={'Sponsored Content'}
                stateMirror={enabled =>
                  setPrefs(p => ({ ...p, monetization: { ...p.monetization, isSponsored: enabled } }))
                }
                info={'Nothing wrong with having sponsors - we just require you let our community know.'}
              />
            </UpgradeAccessOverlay>

            <section style={{ display: !showMoreOptions && 'none' }}>
              <LineDivide theme={theme} style={{ width: '25%' }}/>

              <div style={{ fontSize: 18, fontWeight: 500, margin: '10px 0 10px 0' }}>Behavior</div>

              <div style={{ fontSize: 14, fontWeight: 500, margin: '10px 0 5px 0' }}>Visibility</div>
              <UpgradeAccessOverlay accessLevelRequired={1}>
                <Dropdown
                  options={{
                    'public': 'Public',
                    'unlisted': 'Unlisted',
                    'invite': 'Invite'
                  }}
                  onSelect={visibility => setPrefs(p => ({ ...p, visibility }))}
                />
              </UpgradeAccessOverlay>

              <div style={{ fontSize: 14, fontWeight: 500, margin: '10px 0 5px 0' }}>Chat Access</div>
              <UpgradeAccessOverlay accessLevelRequired={1}>
                <Dropdown
                  options={{
                    'open': 'Open',
                    'verified': 'Verified',
                    'self': 'Self'
                  }}
                  onSelect={access =>
                    setPrefs(p => ({ ...p, chat: { ...p.chat, access } }))
                  }
                />
              </UpgradeAccessOverlay>

              <div style={{ fontSize: 14, fontWeight: 500, margin: '10px 0 5px 0' }}>Chat Mode</div>
              <UpgradeAccessOverlay accessLevelRequired={1}>
                <Dropdown
                  options={{
                    'normal': 'Normal',
                    'emote': 'Emote',
                    'silent': 'Silent'
                  }}
                  onSelect={mode =>
                    setPrefs(p => ({ ...p, chat: { ...p.chat, mode } }))
                  }
                />
              </UpgradeAccessOverlay>

              <div style={{ fontSize: 14, fontWeight: 500, margin: '10px 0 5px 0' }}>Chat Slow Seconds</div>
              <UpgradeAccessOverlay accessLevelRequired={1}>
                <Slider
                  label={'Seconds'}
                  min={0}
                  max={120}
                  minLabel='0s'
                  maxLabel='120s'
                  onSlide={slowSeconds =>
                    setPrefs(p => ({ ...p, chat: { ...p.chat, slowSeconds } }))
                  }
                />
              </UpgradeAccessOverlay>

              <div style={{ height: 1, width: '100%', margin: '5px 0' }}/>

              <LineDivide theme={theme} style={{ width: '25%' }}/>

              <div style={{ fontSize: 18, fontWeight: 500, margin: '10px 0 10px 0' }}>Monitization</div>
              <UpgradeAccessOverlay accessLevelRequired={2}>
                <ToggleCard
                  text={'Enable Pay-per-View'}
                  stateMirror={enabled =>
                    setPrefs(p => ({
                      ...p,
                      monetization: {
                        ...p.monetization,
                        payPerView: { ...p.monetization.payPerView, enabled }
                      }
                    }))
                  }
                  info={'Do you want to restrict access to paid viewers only?'}
                />
              </UpgradeAccessOverlay>
              <UpgradeAccessOverlay accessLevelRequired={2}>
                <Slider
                  label={'Cost'}
                  valuePostfix={` orbs (~$${Number(prefs.monetization.payPerView.cost * 0.012).toLocaleString()})`}
                  min={150}
                  max={20000}
                  minLabel='150 orbs'
                  maxLabel='20k orbs'
                  onSlide={cost =>
                    setPrefs(p => ({
                      ...p,
                      monetization: {
                        ...p.monetization,
                        payPerView: { ...p.monetization.payPerView, cost }
                      }
                    }))
                  }
                  sx={{ display: !prefs.monetization.payPerView.enabled ? 'none' : 'block', marginBottom: 15 }}
                />
              </UpgradeAccessOverlay>

              <LineDivide theme={theme} style={{ width: '25%' }}/>

              <div style={{ fontSize: 18, fontWeight: 500, margin: '15px 0 5px 0' }}>Advanced Moderation</div>

              <div style={{ fontSize: 14, fontWeight: 500, margin: '10px 0 5px 0' }}>Safety Automod Level</div>
              <UpgradeAccessOverlay accessLevelRequired={3}>
                <Dropdown
                  options={{
                    'minimum':  'Minimum | slurs/spam',
                    'moderate': 'Moderate | insults/toxicity',
                    'strict':   'Strict | heavy profanity, borderline',
                    'max':      'Max | Family-friendly, very sanitized'
                  }}
                  initSelection={'minimum'}
                  onSelect={automodLevel => setPrefs(p => ({ ...p, safety: { ...p.safety, automodLevel } }))}
                />
              </UpgradeAccessOverlay>

              <div style={{ fontSize: 14, fontWeight: 500, margin: '10px 0 5px 0' }}>Link Policy</div>
              <UpgradeAccessOverlay accessLevelRequired={3}>
                <Dropdown
                  options={{
                    'all': 'All links',
                    'safe': 'Safe only',
                    'none': 'No links',
                  }}
                  initSelection={'all'}
                  onSelect={linkPolicy => setPrefs(p => ({ ...p, safety: { ...p.safety, linkPolicy } }))}
                />
              </UpgradeAccessOverlay>
            </section>
          </section>

          <div style={{ height: 1, width: '100%', backgroundColor: theme?.ashBay, margin: '25px 0' }}/>

          <section>
            <UpgradeAccessOverlay accessLevelRequired={0}>
              <Button
                text={'Create Card'}
                onClick={async () => {
                  const sendCardCreateRequest = async () => {
                  // ----------------
                  // Input Validation
                  // ----------------
                  // define helper
                    const performValidationChecks = () => {
                      // Only need to check against title, description, and image selection.
                      // All others are dictated by the client structure and the server will
                      // handle the remaining cases of improper usage.
                      function validateClientInput(str, {
                        maxLen = 200,
                        allowNewlines = false,
                        allowEmoji = true
                      } = {}) {
                        const reasons = []
                        if (typeof str !== 'string') return { ok: false, reasons: ['not_string'], cleaned: '' }

                        // basic cleanup (don’t mutate original beyond trim)
                        const cleaned = str.replace(/\s+/g, ' ').trim()

                        // 1) empty / length
                        if (!cleaned) reasons.push('empty')
                        if (cleaned.length > maxLen) reasons.push('too_long')

                        // 2) newline policy
                        if (!allowNewlines && /[\r\n]/.test(str)) reasons.push('newline_not_allowed')

                        // 3) invisible/bidi controls (zero-widths, RTL/LTR overrides)
                        if (/[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/.test(str)) reasons.push('invisible_chars')

                        // 4) zalgo / excessive combining marks (diacritics)
                        // use Unicode property escapes; modern browsers/Node support /u
                        const combiningCount = (str.match(/\p{M}/gu) || []).length // all combining marks
                        if (combiningCount >= 8) reasons.push('zalgo_diacritics')

                        // 5) allowed character surface check (basic latin + common punctuation)
                        // (still allow a bit of unicode, but guard with ratio checks below)
                        // 6) non-basic unicode ratio (emoji/symbols/etc.). allow a bit, block walls.
                        const nonBasic = (str.match(/[^\x20-\x7E]/g) || []).length
                        const ratioNonBasic = nonBasic / Math.max(str.length,1)
                        if (!allowEmoji && nonBasic > 0) reasons.push('non_basic_unicode_disallowed')
                        else if (ratioNonBasic > 0.35 && nonBasic >= 10) reasons.push('non_basic_unicode_heavy')

                        // 7) emoji flood (uses Extended_Pictographic)
                        const emojiMatches = str.match(/\p{Extended_Pictographic}/gu) || []
                        if (emojiMatches.length >= 10) reasons.push('emoji_flood')

                        // 8) number spam (5+ digits in a row) or huge numeric id (18+)
                        if (/\d{5,}/.test(str)) reasons.push('number_spam')
                        if (/\b\d{18,}\b/.test(str)) reasons.push('long_numeric_id')

                        // 9) special char spam (same special 5+ times)
                        if (/([!@#$%^&*_\-+=~])\1{4,}/.test(str)) reasons.push('special_repeat_spam')

                        // 10) any char repeat 8+
                        if (/(.)\1{7,}/.test(str)) reasons.push('char_repeat_spam')

                        // 11) repeated word spam: same word ≥4x
                        if (/\b(\w{2,})\b(?:\s+\1\b){3,}/i.test(cleaned)) reasons.push('word_repeat_spam')

                        // 12) punctuation wall / noisy ratio
                        const punctOnlySeq = cleaned.match(/[^\w\s]{10,}/)
                        const punctCount = (cleaned.match(/[^\w\s]/g) || []).length
                        const punctRatio = punctCount / Math.max(cleaned.length,1)
                        if (punctOnlySeq) reasons.push('punctuation_wall')
                        else if (punctRatio > 0.4 && punctCount >= 10) reasons.push('punctuation_spam')

                        // 13) caps lock yelling
                        const letters = cleaned.match(/[a-z]/gi) || []
                        const uppers = cleaned.match(/[A-Z]/g) || []
                        const upperRatio = uppers.length / Math.max(letters.length,1)
                        if (letters.length >= 10 && upperRatio >= 0.8) reasons.push('caps_lock_yelling')

                        // 14) whitespace spam (runs of 3+ spaces or funky padding)
                        if (/(?:\s{3,})/.test(str)) reasons.push('whitespace_spam')

                        // 15) links/emails (cut on client to save backend)
                        if (/(https?:\/\/|www\.)/i.test(str) || /\b\S+@\S+\.\S+\b/i.test(str)) reasons.push('url_or_email')

                        // 16) hashtag/mention spam
                        const tagCount = (str.match(/[#@]\w+/g) || []).length;
                        if (tagCount >= 6) reasons.push('hashtag_mention_spam')

                        // 17) ascii mode (optional): if you want to hard-require ascii surface for titles
                        // if (!allowedBasic) reasons.push('non_ascii_chars')

                        const ok = reasons.length === 0
                        return { ok, reasons, cleaned }
                      }

                      // global reasons
                      let reasons = []

                      // title check
                      const { reasons: tReasons } = validateClientInput(title)
                      reasons = [...reasons, ...tReasons.map(str=>'Title: '+str)] // update reasons

                      // description check
                      const { reasons: dReasons } = validateClientInput(description)
                      reasons = [...reasons, ...dReasons.map(str=>'Description: '+str)] // update reasons

                      // image check
                      const isImageFileValid   = !!imageFile
                      if (!isImageFileValid) reasons.push('Invalid or no image file provided.')

                      // color check
                      const isColorValid       = /^#(?:[a-fA-F0-9]{3}|[a-fA-F0-9]{4}|[a-fA-F0-9]{6}|[a-fA-F0-9]{8})$/.test(color)
                      if (!isColorValid) reasons.push('Invalid color provided... How?')

                      // preference checks
                      const isPreferencesValid = {
                        accessLevel: prefs.accessLevel >= 0 && prefs.accessLevel <= 5,
                        language: /^(en|es|zh)$/.test(prefs.language),
                        visibility: /^(public|unlisted|invite)$/.test(prefs.visibility),
                        type: /^(chat|stream)$/.test(prefs.type),
                        duration: prefs.duration >= 1 && prefs.duration <= 24,

                        capacity: {
                          max: /^(?:[2-9]|[1-9]\d{1,5}|1000000)$/.test(prefs.capacity.max),
                          overflow: /^(block|queue)$/.test(prefs.capacity.overflow)
                        },

                        chat: {
                          access: /^(open|verified|self)$/.test(prefs.chat.access),
                          mode: /^(normal|emote|slow|silent)$/.test(prefs.chat.mode),
                          slowSeconds: prefs.chat.slowSeconds >= 0 && prefs.chat.slowSeconds <= 120,
                          // followerAgeHours: /^(?:0|[1-9]|[1-9]\d|1\d{2}|20\d|21[0-5]|2160)$/.test(prefs.chat.followerAgeHours)
                        },

                        safety: {
                          isNSFW: typeof prefs.safety.isNSFW === 'boolean',
                          automodLevel: /^(minimum|moderate|strict|max)$/.test(prefs.safety.automodLevel),
                          linkPolicy: /^(all|safe|none)$/.test(prefs.safety.linkPolicy)
                        },

                        monetization: {
                          // tips: { enabled: typeof prefs.monetization.tips.enabled === 'boolean' },
                          // subscriptions: { enabled: typeof prefs.monetization.subscriptions.enabled === 'boolean' },
                          payPerView: {
                            enabled: typeof prefs.monetization.payPerView.enabled === 'boolean',
                            cost: prefs.monetization.payPerView.cost >= 150 && prefs.monetization.payPerView.cost <= 20000
                          },
                          isSponsored: typeof prefs.monetization.isSponsored === 'boolean'
                        },

                        // vod: { who: /^(none|self|subs|all)$/.test(prefs.vod.who) }
                      }
                      const isAllPreferencesValid =
                        ((o) => {
                          function check(x) {
                            return Object.values(x).every(v =>
                              v && typeof v === 'object' && !Array.isArray(v)
                                ? check(v)
                                : v !== false
                            );
                          }
                          return check(o)
                        })(isPreferencesValid)
                      if (!isAllPreferencesValid) reasons.push('Invalid preferences provided... How?') // update reasons

                      // determine if we're good to go
                      const success = reasons.length === 0

                      return { success, reasons }
                    }
                    // perform check
                    const { success: isFieldsValid, reasons } = performValidationChecks()
                    if (!isFieldsValid) {
                      emitNotificationEvent('Error', <div>
                        <div>Invalid fields present:</div>
                        <ul style={{ margin: '2px 0'}}>
                          {reasons.map((str, i)=>(<li key={'reason-key'+i}>{str}</li>))}
                        </ul>
                      </div>, <ErrorNotifySVG/>, theme._p_red)
                      return
                    }

                    // ----------------
                    // Generate Request
                    // ----------------
                    const fetchedAccessJsonWebToken = getCookie('ajwt')
                    const fetchedAJWTValidCheck = fetchedAccessJsonWebToken !== undefined
                    if (!fetchedAJWTValidCheck) {
                      emitNotificationEvent('Error', 'Authentication error. Try again later.', <ErrorNotifySVG/>, theme._p_red)
                      return
                    }

                    const API_URI = buildApiUrl('core', '/api/v1/core/create')
                    const HEADERS = {
                      context: 'card',
                      'Content-type': 'multipart/form-data',
                      authorization: `Bearer ${fetchedAccessJsonWebToken}`
                    }
                    const REQ_BODY = {
                      card: {
                        content: {
                          text: { title, description },
                          media: { colors: { primaryColorHex: color[0] } },
                        },
                        preferences: { content: prefs }
                      }
                    }

                    // ---------------
                    // Perform Request
                    // ---------------
                    const cardBlob = new Blob([JSON.stringify(REQ_BODY)], { type: 'application/json' })
                    // const compressedImage = await compressImage(imageFile) // not using at the moment - breaks gifs

                    const FORM_DATA = new FormData()
                    FORM_DATA.append('config', cardBlob)
                    FORM_DATA.append('primaryImage', imageFile)
                    try {
                      // Communicate with Core node
                      const response = await axios({
                        method: 'post',
                        url: API_URI,
                        data: FORM_DATA,
                        headers: HEADERS
                      })
                      const { data } = response
                      const { payload } = data['PubSub Response']
                      const { card = undefined } = payload

                      // Prevent invalid data
                      if (card === undefined) {
                        emitNotificationEvent('Uh oh!', 'Error: Request returned invalid card data!?', <ErrorNotifySVG/>, 'red')
                        return
                      }

                      // Request assumed to have succeeded - report positive status and update application navigation.
                      emitNotificationEvent('Success!', 'Card created successfully!', <SuccessSVG/>, 'green')
                      emitCardsFeedInvalidateEvent()

                      // Clearing the form data
                      setPage(0)
                      setTitle('')
                      setDesc('')
                      setImageBlobURL('')
                      setImageFile(undefined)
                      setColor(['#5843eb'])
                      setPrefs(defaultPrefs)

                      // Closing modal
                      emitModalPopAllEvent()
                    } catch (err) {
                      const errors = err?.response?.data['PubSub Response']?.errors

                      // Image-size Error
                      let imageSizeCheck = errors?.join(',')
                      if (imageSizeCheck?.includes('413')) {
                        emitNotificationEvent('Error', 'Image size too large!', <ErrorNotifySVG/>, 'red')
                        return
                      }

                      // Check for community standard violation
                      const communityStandardViolationCheck = errors?.some(e=>e.includes('standards'))
                      if (communityStandardViolationCheck) {
                        const errList = (<ul>{errors.map((err, i) => <li key={`err-${i}`}>{err}</li>)}</ul>)
                        emitNotificationEvent('Automod - Could Not Create Card', errList, <ShieldIcon style={{ fill: theme.textino }}/>, theme._p_purple)
                        return
                      }

                      // Fail all
                      const headerMessage = err?.response?.data['PubSub Response']?.header?.message
                      emitNotificationEvent('Error', headerMessage, <ErrorNotifySVG/>, 'red')
                    }
                  }
                  const validAccessLevel = userState.accessLevel >= 0
                  if (validAccessLevel) {
                    sendCardCreateRequest()
                  }
                }}
                margin={0}
                padding={0}
                sx={{
                  '& > button': {
                    color: theme?.textino,
                    backgroundColor: theme.atmosphericBay,
                    borderStyle: 'none',
                    borderRadius: '0',
                    height: 55,
                    padding: 0,
                    margin: 0,
                    '&:hover': {
                      height: 55,
                      backgroundColor: theme._p_purple,
                      filter: 'brightness(100%)',
                      color: 'white'
                    },
                    '&:active': {
                      filter: 'brightness(90%)'
                    }
                  }
                }}
              />
            </UpgradeAccessOverlay>
          </section>

        </div>
      </div>
    </CardInfoPanelContainer>
  )

  return (<>
    {(() => {
      switch (page) {
      // case 0: return cardTypeSelectionPanel()
      case 1: return cardInfoPanel()
      }
    })()}
  </>)
}
