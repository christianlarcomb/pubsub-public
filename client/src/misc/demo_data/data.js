// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import ContentDemoImageAurora from '../../assets/images/content_demo_image_aurora.png'
import ContentDemoImageLagoon from '../../assets/images/content_demo_image_lagoon.png'
import ContentDemoImageNeon from '../../assets/images/content_demo_image_neon.png'
import ContentDemoImageSunset from '../../assets/images/content_demo_image_sunset.png'

// constants
const N_NUM_DEMO_CONTENT = 60
const N_NUM_DEMO_MSGS = 100
const N_NUM_DEMO_MEMBERS = 15
const CONTENT_DEMO_IMAGES = [ContentDemoImageAurora, ContentDemoImageSunset, ContentDemoImageLagoon, ContentDemoImageNeon]
const COLOR_TUPLES = [
  ['#ff5e62', '#ffc371', '#ff6f61'],
  ['#36d1dc', '#5b86e5', '#ff6f61'],
  ['#ad5389', '#3c1053', '#6a0572'],
  ['#56ab2f', '#a8e063', '#76b852'],
  ['#ff9966', '#ff5e62', '#ffffff']
]
const DEMO_ORB_COSTS = [150, 250, 500, 750, 1000, 1500]

const DemoContent = [...Array(N_NUM_DEMO_CONTENT).keys().map((_, i) => ({
  _id: `demo-content-${i + 1}`,

  meta: {
    expirationEpoch: (Math.floor(Date.now()) - process.env.REACT_APP_META_EPOCH) + (i * 60 * 60 * 1000),
    poster: {
      uuid: 0, // just defaulting to default user state uuid for join perms
      suid: i % N_NUM_DEMO_MEMBERS,
      username: `user${i + 1}`
    }
  },

  content: {
    text: {
      title: [
        "play design late night",
        "create ai for beginners",
        "chat about skyrim live session",
        "stream skyrim deep dive",
        "play ai deep dive",
        "create design late night",
        "discuss skyrim late night",
        "learn movies speedrun",
        "explore music live session",
        "create history deep dive",
        "join minecraft q&a",
        "chat about design speedrun",
        "explore minecraft today",
        "learn skyrim for beginners",
        "watch movies hangout",
        "chat about fitness deep dive",
        "discuss history late night",
        "explore history deep dive",
        "build movies late night",
        "watch design hangout"
      ].at(i % 20),
      description: [
        "tune in to sharing tips — get involved.",
        "this is all about random convos — stick around.",
        "chill session of building cool stuff — bring snacks.",
        "this is all about deep thoughts — chat open.",
        "we’re going live for late night energy — let’s go!",
        "tune in to building cool stuff — stick around.",
        "join me on deep thoughts — chat open.",
        "don’t miss deep thoughts — come thru.",
        "we’re going live for deep thoughts — get involved.",
        "join me on a speedrun attempt — stick around.",
        "hang out while we do crazy fun — stick around.",
        "hang out while we do late night energy — it’s happening rn.",
        "join me on some learning together — vibes only.",
        "hang out while we do casual vibes — let’s go!",
        "join me on crazy fun — come thru.",
        "tune in to sharing tips — it’s happening rn.",
        "this is all about random convos — let’s go!",
        "this is all about sharing tips — let’s go!",
        "hang out while we do casual vibes — let’s go!",
        "join me on building cool stuff — vibes only."
      ].at(i % 20)
    },
    media: {
      blobURL: CONTENT_DEMO_IMAGES.at(i % CONTENT_DEMO_IMAGES.length),
      icon: { cdnPath: '' },
      colors: { primaryColorHex: '#' + ((1<<24)*Math.random()|0).toString(16).padStart(6,'0') }
    }
  },

  preferences: {
    content: {
      accessLevel: i % 6,
      language: ['en', 'es', 'zh']?.at(i % 3),
      visibility: ['public','followers','unlisted','invite','practice','subscribers']?.at(i % 5),
      type: ['group','stream']?.at(i % 2),
      duration: i % 25,
      capacity: { max: i%1000, overflow: ['block','queue'].at(i % 2) },

      chat: {
        access: (() => { switch(i%3) { case 0: return 'en'; case 1: return 'es'; case 2: return 'zh' } })(),
        mode: ['normal','emote-only','slow','silent'].at(i % 4),
        slowSeconds: i % 240,
        followerAgeHours: i % 2160
      },

      safety: {
        isNSFW: i % 2,
        automodLevel: i % 4,
        linkPolicy: ['all-links','safe-links-only','no-links'].at(i % 3)
      },

      monetization: {
        tips: { enabled: Boolean((i) % 2) },
        subscriptions: { enabled: Boolean((i+1) % 2) },
        payPerView: {
          enabled: (i % 2 === 1) || (i % 6 === 0),
          cost: DEMO_ORB_COSTS[i % DEMO_ORB_COSTS.length]
        },
        isSponsored: Boolean((i+3) % 2)
      },

      vod: { who: ['none','self','subs','all'].at(i % 4) }
    }
  }
}))]

const DEMO_LANGUAGES = ['en', 'es', 'fr', 'pt', 'de']
const DEMO_REGIONS = ['us', 'ca', 'mx', 'br', 'gb', 'fr', 'de', 'jp', 'au']
const DEMO_CHAT_TEXTS = [
  'welcome in everyone',
  'ggs that play was clean',
  'audio sounds better now',
  'clipping that timestamp',
  'anyone else seeing lag spikes?',
  'drop your setup in chat',
  'that strategy actually works',
  'good call on the route swap',
  'taking questions for a minute',
  'brb grabbing water'
]
const DEMO_CHAT_SHORT_TEXTS = ['yo', 'gg', 'nice', 'lol', 'bet', 'ok']
const DEMO_CHAT_LONG_SEGMENTS = [
  'running a quick breakdown on what changed this round and why the rotation timing improved after that adjustment',
  'if anyone wants a full setup walkthrough i can pin the settings and recap the key differences between this and the previous attempt',
  'this clip is mostly for reviewing the micro decisions because the macro plan was fine but the execution and spacing needed cleanup',
  'watch the next minute closely because this is where we test the safer pathing and compare consistency against the high-risk route',
  'i will drop a timestamped summary after this so you can replay each section and compare the before versus after behavior'
]

const DemoMessages = [...Array(N_NUM_DEMO_MSGS).keys().map((_, i) => {
  const posterUUID = i % N_NUM_DEMO_MEMBERS
  const postedEpoch = Date.now() - ((N_NUM_DEMO_MSGS - i) * (7000 + ((i % 5) * 3200)))
  const hasAttachment = i % 11 === 0
  const hasEmotes = i % 4 === 0
  const isReply = i > 3 && i % 6 === 0
  const baseText = DEMO_CHAT_TEXTS[i % DEMO_CHAT_TEXTS.length]
  const isShortMessage = i % 7 === 0
  const isLongMessage = i % 5 === 0
  const shortText = DEMO_CHAT_SHORT_TEXTS[i % DEMO_CHAT_SHORT_TEXTS.length]
  const longText = `${DEMO_CHAT_LONG_SEGMENTS[i % DEMO_CHAT_LONG_SEGMENTS.length]}. ${DEMO_CHAT_LONG_SEGMENTS[(i + 2) % DEMO_CHAT_LONG_SEGMENTS.length]}. ${baseText}. #${1000 + i}`
  const mediumText = `${baseText}${i % 8 === 0 ? ` #${1000 + i}` : ''}${i % 9 === 0 ? ' !' : ''}`
  const text = (isShortMessage ? shortText : (isLongMessage ? longText : mediumText)).slice(0, 250)

  return {
    _id: `demo-msg-${i + 1}`,
    id: posterUUID, // kept for legacy mock consumers

    meta: {
      postedEpoch,
      region: DEMO_REGIONS[i % DEMO_REGIONS.length],
      language: DEMO_LANGUAGES[i % DEMO_LANGUAGES.length],
      poster: {
        uuid: posterUUID,
        suid: posterUUID,
        username: { content: `username_${posterUUID + 1}` },
        nameColorHex: COLOR_TUPLES[posterUUID % COLOR_TUPLES.length][2]
      }
    },

    contents: {
      text,
      fileURLs: hasAttachment ? [`demo/media/chat-attachment-${(i % 7) + 1}.jpg`] : [],
      emotes: hasEmotes ? [':wave:', ':fire:'].slice(0, (i % 2) + 1) : [],
      repliedMsgId: isReply ? `demo-msg-${Math.max(1, i - ((i % 4) + 1))}` : ''
    }
  }
})]

const DemoMembers = [...Array(N_NUM_DEMO_MEMBERS).keys().map((_, i) => {
  const accessLevel = -1 + (i % 7)
  const permissionsLevel = [0, 0, 0, 1, 2, 3, -1][i % 7]

  return {
    _id: i,
    identifier: {
      username: { content: `username_${i + 1}` }
    },
    media: {
      avatar: { cdnPath: '' },
      banner: { cdnPath: '' },
      colors: {
        primaryColorHex: COLOR_TUPLES[i % COLOR_TUPLES.length][0],
        secondaryColorHex: COLOR_TUPLES[i % COLOR_TUPLES.length][1],
        nameColorHex: COLOR_TUPLES[i % COLOR_TUPLES.length][2]
      }
    },
    status: {
      access: { level: accessLevel },
      permissions: { level: permissionsLevel }
    },
    preferences: {
      language: DEMO_LANGUAGES[i % DEMO_LANGUAGES.length],
      region: DEMO_REGIONS[i % DEMO_REGIONS.length]
    },
    // Keeping session-ish metadata for local mock experimentation.
    userSession: {
      content: {
        [i]: {
          isModerator: i % 5 === 0,
          isKicked: i % 13 === 0
        }
      },
      pubsub: {
        isCommunityMaster: i % 9 === 0,
        isTimedOut: i % 7 === 0,
        accessLevel
      }
    },
    userStream: undefined
  }
})]

const DemoDevices = [
  { suid: 'debug-mobile', deviceClass: 'mobile', deviceName: 'Safari on iPhone', dateEpoch: Date.now() - 86400000, isCurrentDevice: true },
  { suid: 'debug-desktop-1', deviceClass: 'desktop', deviceName: 'Chrome on Windows', dateEpoch: Date.now() - 172800000 },
  { suid: 'debug-desktop-2', deviceClass: 'desktop', deviceName: 'Firefox on macOS', dateEpoch: Date.now() - 259200000 }
]

export {
  DemoContent,
  DemoMessages,
  DemoMembers,
  DemoDevices
}
