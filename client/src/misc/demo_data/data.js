// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// constants
const N_NUM_DEMO_CARDS = 10
const N_NUM_DEMO_MSGS = 100
const N_NUM_DEMO_MEMBERS = 15
const COLOR_TUPLES = [
  ['#ff5e62', '#ffc371', '#ff6f61'],
  ['#36d1dc', '#5b86e5', '#ff6f61'],
  ['#ad5389', '#3c1053', '#6a0572'],
  ['#56ab2f', '#a8e063', '#76b852'],
  ['#ff9966', '#ff5e62', '#ffffff']
]

const DemoCards = [...Array(N_NUM_DEMO_CARDS).keys().map((_, i) => ({
  id: i + 1,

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
      icon: { cdnURL: '' },
      colors: { primaryColorHex: '#' + ((1<<24)*Math.random()|0).toString(16).padStart(6,'0') }
    }
  },

  preferences: {
    content: {
      accessLevel: i % 6,
      language: ['en', 'es', 'zh']?.at(i % 3),
      visibility: ['public','followers','unlisted','invite','practice','subscribers']?.at(i % 5),
      type: ['chat','stream']?.at(i % 2),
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
        payPerView: { enabled: Boolean((i+2) % 2), cost: i % 200 },
        isSponsored: Boolean((i+3) % 2)
      },

      vod: { who: ['none','self','subs','all'].at(i % 4) }
    }
  }
}))]

const DemoMessages = [...Array(N_NUM_DEMO_MSGS).keys().map((_, i) => ({
  id: (i % N_NUM_DEMO_MEMBERS),

  meta: {
    postedEpoch: Math.floor(Date.now()) + (i * 10),
    region: 'us',
    language: 'en',
    poster: {
      username: `user${(i % N_NUM_DEMO_MEMBERS)}`,
      nameColorHex: COLOR_TUPLES[i % 5][2],
      uuid: (i % N_NUM_DEMO_MEMBERS),
      suid: (i % N_NUM_DEMO_MEMBERS)
    }
  },

  contents: {
    text: `Message: #${i + 1}. `.repeat((i % 25) + 1),
    fileURLs: [''],
    emotes: [''],
    repliedMsgId: ''
  }
}))]

const DemoMembers = [...Array(N_NUM_DEMO_MEMBERS).keys().map((_, i) => ({
  userDoc: {
    _id: i,
    identifier: { username: `username_${i + 1}` },
    media: {
      avatar: '',
      banner: '',
      colors: {
        primaryColorHex: COLOR_TUPLES[i % 5][0],
        secondaryColorHex: COLOR_TUPLES[i % 5][1],
        nameColorHex: COLOR_TUPLES[i % 5][2]
      }
    }
  },
  userSession: {
    cards: {
      [i]: { isModerator: true, isKicked: !!((i + 1) % 2) }
    },
    pubsub: {
      isCommunityMaster: !!(i % 2),
      isTimedOut: !!((i + 1) % 2),
      accessLevel: -1 + (i % 6)
    }
  },
  userStream: undefined
}))]

export {
  DemoCards,
  DemoMessages,
  DemoMembers
}
