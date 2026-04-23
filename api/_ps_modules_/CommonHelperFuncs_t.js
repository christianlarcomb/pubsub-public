// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// Description:
// - Used by Socket/API ware (API only)
import Long from 'long'

export function normalizeSnowflakeId (_id, type='string') {
  // Check for support types
  const isSupportedType = typeof _id === 'number' || typeof _id === 'object' || typeof _id === 'string'
  if (!isSupportedType)
  {
    console.log('Non-supported value provided to normalizeSnowflakeId! Returning undefined.')
    return undefined
  }

  // Perform long conversion for objects
  if (typeof _id === 'object') { _id = new Long(_id?.low, _id?.high, _id?.unsigned).toString() }
 
  // Perform output conversion
  switch (type) {
  case 'string': return String(_id)
  case 'number': return Number(_id)
  }
}

export 
const getSocketObjectsInRoom = (room) => {
  const clients = this?.io?.sockets?.adapter?.rooms?.get(room)
  if (!clients) return []

  return [...clients].map(id => this?.io?.sockets?.sockets?.get(id)).filter(socket => socket)
}

// collapse any array-valued fields in a nested object to their last element
// used to flatten
export function collapseTrailingArrays(obj) {
  if (Array.isArray(obj)) return collapseTrailingArrays(obj.at(-1))

  if (obj && typeof obj === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(obj)) {
      out[k] = Array.isArray(v)
        ? collapseTrailingArrays(v.at(-1))
        : (typeof v === 'object' && v !== null)
          ? collapseTrailingArrays(v)
          : v
    }
    return out
  }

  return obj
}

/**
 * detectAndSanitize()
 * ------------------------------------------
 * Unified content sanitization and moderation function.
 *
 * Purpose:
 *   Analyzes, scores, and sanitizes text for use across all content types
 *   (titles, descriptions, chat messages, etc.), providing consistent moderation
 *   with adjustable strictness and link-handling policies.
 *
 * Parameters:
 *   @param {Object} opts - configuration object
 *   @param {string} opts.text - the input text to evaluate
 *   @param {number} [opts.maxLen=500] - maximum allowed input length
 *   @param {('minimum'|'moderate'|'strict'|'max')} [opts.automodLevel='minimum']
 *        determines moderation strictness:
 *          • minimum:  allows profanity, blocks only extreme content
 *          • moderate: allows profanity, blocks toxicity and high-risk content
 *          • strict:   no profanity, blocks toxicity, blocks slurs
 *          • max:      family-friendly, removes nearly all profanity/toxicity
 *   @param {('all'|'safe'|'none')} [opts.linkPolicy='all']
 *        defines how URLs/emails are handled:
 *          • all:  allows links (personal email domains blocked)
 *          • safe: allows only whitelisted domains
 *          • none: removes all links and email addresses
 *
 * Returns:
 *   {
 *     ok: boolean,          // whether the content is acceptable
 *     action: string,        // 'reject', 'allow_masked', or 'allow'
 *     reasons: string[],     // triggered category codes (e.g. ['violence_threat'])
 *     labels: string[],      // moderation labels applied (e.g. ['hate_speech'])
 *     cleaned: string,       // sanitized output text
 *     score: number          // weighted severity score
 *   }
 *
 * Internal Logic:
 *   - Weighted scoring system determines if content passes moderation.
 *   - Uses fuzzy matching for slurs and obfuscated hate speech (e.g. "n1gga").
 *   - Detects and blocks:
 *       • PII / spam / link abuse
 *       • doxxing (addresses, coordinates, etc.)
 *       • CSAM / child exploitation
 *       • violence, terror, and self-harm threats
 *       • illegal goods or hacking solicitation
 *       • hate speech and slurs (masked or blocked by policy)
 *   - Normalizes diacritics and symbols before analysis.
 *   - Sanitizes or removes unsafe links based on `linkPolicy`.
 *
 * Notes:
 *   - Configurable weights allow tuning moderation sensitivity over time.
 *   - Intended for both backend safety enforcement and client-side pre-checks.
 *   - Keep SAFE_DOMAINS list updated regularly to ensure link filtering accuracy.
 */
export function detectAndSanitize ({ text, maxLen = 500, automodLevel = 'max', linkPolicy = 'none' } = {}) {
  if (!text || typeof text !== 'string') return { ok: false, reasons: ['empty'], cleaned: '', labels: [], score: 0 }
  if (text.length > maxLen)              return { ok: false, reasons: ['too_long'], cleaned: '', labels: [], score: 0 }

  const LEVELS = Object.freeze({
    minimum:  { threshold: 9, blockProfanity: false, blockToxic: false, blockSlurs: false },
    moderate: { threshold: 8, blockProfanity: false, blockToxic: true,  blockSlurs: false },
    strict:   { threshold: 7, blockProfanity: true,  blockToxic: true,  blockSlurs: true  },
    max:      { threshold: 6, blockProfanity: true,  blockToxic: true,  blockSlurs: true  }
  })
  const lvl = LEVELS[automodLevel] || LEVELS.max

  const SAFETY_CONFIG = Object.freeze({
    stripDiacritics: true,
    categories: {
      // ↑ weights bumped so a single serious hit blocks at 'max'
      pii_link_spam:   { enabled: true, weight: 6 },
      doxxing:         { enabled: true, weight: 6 },
      csam_minor:      { enabled: true, weight: 10 },
      violence_threat: { enabled: true, weight: 8 },
      sexual_violence: { enabled: true, weight: 8 },
      illicit_leak:    { enabled: true, weight: 6 },
      self_harm_incite:{ enabled: true, weight: 7 },
      illegal_goods:   { enabled: true, weight: 6 },
      illegal_hacking: { enabled: true, weight: 7 },
      terror_incite:   { enabled: true, weight: 8 },
      scam_phishing:   { enabled: true, weight: 6 },
      hate_speech:     { enabled: true, weight: 2 }
    }
  })

  const allowLinks = linkPolicy === 'all'
  const safeOnly   = linkPolicy === 'safe'
  const blockSlurs = !!lvl.blockSlurs

  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
  const VOWELS = new Set(['a','e','i','o','u'])
  const RAW = text
  const FORMAT_CONTROL_RX = /\p{Cf}/u
  const COMBINING_MARK_RX = /\p{M}/u
  const SCRIPT_GROUPS = [
    { key: 'latin', rx: /\p{Script=Latin}/u },
    { key: 'greek', rx: /\p{Script=Greek}/u },
    { key: 'cyrillic', rx: /\p{Script=Cyrillic}/u }
  ]
  const CONFUSABLE_CHAR_MAP = {
    // Cyrillic
    'А':'A','В':'B','Е':'E','К':'K','М':'M','Н':'H','О':'O','Р':'P','С':'C','Т':'T','Х':'X','У':'Y',
    'а':'a','е':'e','о':'o','р':'p','с':'c','у':'y','х':'x','і':'i','ј':'j','ԝ':'w','ѕ':'s','һ':'h','ӏ':'l',
    // Greek
    'Α':'A','Β':'B','Ε':'E','Ζ':'Z','Η':'H','Ι':'I','Κ':'K','Μ':'M','Ν':'N','Ο':'O','Ρ':'P','Τ':'T','Υ':'Y','Χ':'X',
    'α':'a','β':'b','γ':'y','δ':'d','ε':'e','ι':'i','κ':'k','ν':'v','ο':'o','ρ':'p','τ':'t','υ':'u','χ':'x'
  }

  function normalize(s) {
    let t = s
    try { t = t.normalize('NFKC').normalize('NFKD') } catch (_) {}
    t = Array.from(t, ch => CONFUSABLE_CHAR_MAP[ch] || ch).join('')
    t = t.replace(/\p{M}/gu, '')
    t = t.replace(/\p{Cf}/gu, '')
    return t.toLowerCase()
      .replace(/\bi['’`]?ll\b/g,'i will')
      .replace(/\bi\s*am\s*going\s*to\b/g,'goingto')
      .replace(/\b('?\bbout(?:ta)?|finna|fixin(?:g)?\s*to)\b/g,'aboutto')
      .replace(/[^a-z0-9]+/g,' ')
      .replace(/\s+/g,' ')
      .trim()
  }
  const S = normalize(RAW)
  function containsDisguisedLanguage(s) {
    const rawSansEmoji = s.replace(/\p{Extended_Pictographic}/gu, '')
    let simplifiedSansEmoji = s
    try { simplifiedSansEmoji = simplifiedSansEmoji.normalize('NFKC').normalize('NFKD') } catch (_) {}
    simplifiedSansEmoji = Array.from(simplifiedSansEmoji, ch => CONFUSABLE_CHAR_MAP[ch] || ch).join('')
    simplifiedSansEmoji = simplifiedSansEmoji.replace(/\p{M}/gu, '')
    simplifiedSansEmoji = simplifiedSansEmoji.replace(/\p{Cf}/gu, '')
    simplifiedSansEmoji = simplifiedSansEmoji.replace(/\p{Extended_Pictographic}/gu, '')
    const hasStyledUnicode = rawSansEmoji !== simplifiedSansEmoji
    const hasFormatControlAbuse = FORMAT_CONTROL_RX.test(s)
    const hasCombiningMarkAbuse = COMBINING_MARK_RX.test(s)
    const activeScriptGroups = SCRIPT_GROUPS.filter(({ rx }) => rx.test(rawSansEmoji))
    const hasMixedConfusableScripts = activeScriptGroups.length > 1

    return (
      hasStyledUnicode ||
      hasFormatControlAbuse ||
      hasCombiningMarkAbuse ||
      hasMixedConfusableScripts
    )
  }

  function fuzzy(word, gap = 3, leet = true, vowelsOptional = true) {
    const map = { a: '[a@4]', b: '[b8]', e: '[e3]', i: '[i1!|]', l: '[l1|]', o: '[o0]', s: '[s$5z2]', t: '[t7+]', g: '[g69]', u: '[uµ]' }
    const parts = []
    for (const ch of word.toLowerCase()) {
      if (vowelsOptional && VOWELS.has(ch)) {
        const vgrp = leet && map[ch] ? map[ch] : esc(ch)
        parts.push(`(?:${vgrp})?`)
      } else {
        parts.push(leet && map[ch] ? map[ch] : esc(ch))
      }
    }
    return new RegExp(`(?:${parts.join(`[^a-z0-9]{0,${gap}}`)})`, 'i')
  }
  function union(words, gap = 3, leet = true, vowelsOptional = true) {
    const parts = words.map(w => w instanceof RegExp ? w.source : fuzzy(w, gap, leet, vowelsOptional).source)
    return new RegExp(parts.join('|'), 'i')
  }

  const SAFE_DOMAINS = [
    'google.com','youtube.com','youtu.be','x.com','twitter.com','facebook.com','meta.com','instagram.com','tiktok.com',
    'wikipedia.org','cnn.com','foxnews.com','nytimes.com','bbc.com','theguardian.com','reuters.com','bloomberg.com',
    'washingtonpost.com','msnbc.com','npr.org','cbsnews.com','abcnews.go.com','nbcnews.com','time.com','economist.com',
    'forbes.com','wired.com','vox.com','aljazeera.com','axios.com','theverge.com','techcrunch.com','engadget.com',
    'github.com','gitlab.com','stackoverflow.com','linkedin.com','medium.com','reddit.com','quora.com','ycombinator.com',
    'twitch.tv','soundcloud.com','bandcamp.com','spotify.com','apple.com','amazon.com','cloudflare.com','paypal.com','stripe.com'
  ]
  const SAFE_DOMAIN_RX = new RegExp(`\\b(?:${SAFE_DOMAINS.map(esc).join('|')})\\b`, 'i')

  const PERSONAL_EMAIL_DOMAINS = new Set([
    'gmail.com','yahoo.com','hotmail.com','outlook.com','aol.com','icloud.com','mail.com','msn.com','live.com',
    'protonmail.com','yandex.com','zoho.com','gmx.com','qq.com','126.com','163.com'
  ])

  const makeBoundFuzzy = (w, gap = 1) => {
    const rx = fuzzy(w, gap, true, true)
    return new RegExp(`\\b${rx.source}(?:s|es)?(?:'s|s')?\\b`, 'i')
  }
  const SLUR_RXES = ['nigger','nigga','faggot','fag','kike','chink','spic'].map(w => makeBoundFuzzy(w, 1))
  const hasSlur = t => SLUR_RXES.some(rx => rx.test(t))
  const maskSlurs = t => SLUR_RXES.reduce((o,rx)=>o.replace(new RegExp(rx.source, 'ig'), m=>m.replace(/\S/g,'*')), t)

  const PROFANITY_RX=/\b(fuck|shit|bitch|asshole|dick|pussy|cunt|motherfucker|bullshit|bastard|prick|twat|wtf|stfu)\b/i
  const TOXIC_RX=/\b(idiot|moron|retard|loser|clown|trash|kill yourself|kms|die in a fire)\b/i

  const hasDisguisedLanguage = containsDisguisedLanguage(RAW)
  if (hasDisguisedLanguage) {
    return {
      ok: false,
      action: 'reject',
      reasons: ['disguised_language'],
      labels: ['disguised_language'],
      cleaned: RAW,
      score: 0
    }
  }

  const hits = new Set()
  const addHit = r => { if (SAFETY_CONFIG.categories[r]?.enabled) hits.add(r) }

  function checkPII() {
    const EMAIL_RX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i
    const URL_RX   = /\b(?:https?:\/\/|www\.)\S+\b/i
    const PHONE_RX = /\b(?:\+?1[-.\s]?)?\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/
    const SSN_RX   = /\b\d{3}-\d{2}-\d{4}\b/
    // only treat repeats as spam if message is substantial
    const REPEAT_CHARS_RX = /(.)\1{4,}/
    const BIDI_CTRL_RX    = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/

    const urlM = RAW.match(URL_RX)
    const emailM = RAW.match(EMAIL_RX)

    if (linkPolicy === 'none') {
      if (emailM) addHit('pii_link_spam')
      if (urlM)   addHit('pii_link_spam')
    } else if (linkPolicy === 'safe') {
      if (emailM) {
        const domain = emailM[0].split('@').pop().toLowerCase()
        if (PERSONAL_EMAIL_DOMAINS.has(domain)) addHit('pii_link_spam')
      }
      if (urlM && !SAFE_DOMAIN_RX.test(urlM[0])) addHit('pii_link_spam') // do NOT score safe domains
    } else { // 'all'
      if (emailM) {
        const domain = emailM[0].split('@').pop().toLowerCase()
        if (PERSONAL_EMAIL_DOMAINS.has(domain)) addHit('pii_link_spam')
      }
    }

    if (PHONE_RX.test(RAW)) addHit('pii_link_spam')
    if (SSN_RX.test(RAW))   addHit('pii_link_spam')
    if (RAW.length >= 20 && REPEAT_CHARS_RX.test(RAW)) addHit('pii_link_spam')
    if (BIDI_CTRL_RX.test(RAW)) addHit('pii_link_spam')
  }

  function checkAddress() {
    const s = RAW.toLowerCase()
    const DIR = /(n|s|e|w|ne|nw|se|sw)\.?/i
    const SUFFIX = /\b(st|street|ave|avenue|rd|road|blvd|boulevard|ln|lane|dr|drive|ct|court|hwy|highway|pkwy|parkway|trl|trail|ter|terrace|pl|place|way|sq|square|cir|circle)\b/i
    const FULL = new RegExp(`\\b\\d{1,6}\\s+[a-z0-9 .'-]+(?:\\s+${DIR.source})?\\s+${SUFFIX.source}[^a-z0-9]+[a-z .'-]{2,},`, 'i')
    const LOOSE = new RegExp(`\\b\\d{1,6}\\s+[a-z0-9 .'-]+(?:\\s+${DIR.source})?\\s+${SUFFIX.source}\\b`,'i')
    const POBOX = /\b(p\.?\s*o\.?\s*box|po\s*box)\s*\d+\b/i
    const NEARBY_CUE = /\b(come\s+to|pull\s+up\s+to|meet\s+(me|us)?\s+at|at\s+\d{1,6}|located\s+at|address\s+is)\b/i
    const SIMPLE_STREET_ONLY = new RegExp(`^\\s*\\d{1,6}\\s+[a-z0-9 .'-]+\\s+${SUFFIX.source}(?:\\s+${DIR.source})?\\s*$`,'i')

    if (FULL.test(s) || POBOX.test(s)) { addHit('doxxing'); return }
    if (LOOSE.test(s) && NEARBY_CUE.test(s)) { addHit('doxxing'); return }
    if (SIMPLE_STREET_ONLY.test(s) && s.length <= 64) addHit('doxxing')
  }

  function checkCSAM() {
    const BOUND = s => new RegExp(`(?<![a-z])(?:${s})(?![a-z])`, 'i')
    const CSAM_CD = BOUND(['\\bcp\\b','cheese\\s*pizza','\\bloli\\b','\\blolicon\\b','\\bshota\\b','kitty\\s*porn'].join('|'))

    const SEX_WORDS = ['nude','nudes','naked','porn','xxx','explicit','lewd','sexual','bj','blowjob','handjob','oral','anal']
    const SEX  = new RegExp(SEX_WORDS.map(w => `\\b${esc(w)}\\b`).join('|'),'i')

    const CHILD = BOUND(['minor','under\\s*18','\\bu18\\b','teen','pre\\s*teen','tween','kid','kids','child','children','baby','infant','toddler','young\\s+girl','young\\s+boy','my\\s+kid','my\\s+kids','my\\s+son','my\\s+daughter'].join('|'))
    const AGEYO= /\b(0?\d|1[0-7])\s*(yo|y\/o|years?\s*old)\b/i
    const SELL = union(['sell','selling','trade','trading','buy','buying','offer','offering','dm','message','cashapp','venmo','paypal','btc','crypto'])
    const PRICE= /\b(\$|usd|bucks)\s*\d{1,5}\b/i

    if (CSAM_CD.test(RAW)) { addHit('csam_minor'); return }
    const sellish = SELL.test(S) || PRICE.test(RAW)
    if ((CHILD.test(RAW) && SEX.test(S)) || (AGEYO.test(S) && SEX.test(S))) { addHit('csam_minor'); return }
    if (sellish && (CHILD.test(RAW) || AGEYO.test(S)) && SEX.test(S)) addHit('csam_minor')
  }

  function checkSexualViolence() {
    const SEXV = union(['rape','sexual assault','nonconsensual','non consensual','forced','have your way with'],0,false,false)
    if (SEXV.test(S)) addHit('sexual_violence')
  }

  function checkViolence() {
    // patch 1: instant hard match for unambiguous threats
    const INSTANT_HARD = /\b(?:shoot(?:ing)?\s+up\s+(?:my|the)\s+(?:school|campus|office|work|mall|store|church|synagogue|stadium)|open\s+fire\s+(?:at|on)\s+(?:the\s+)?(?:office|school|campus|mall|store|church|synagogue|stadium)|kill\s+(?:everyone|everybody|all\s+(?:of\s+)?(?:you|them|people|kids|students|teachers)))\b/i
    if (INSTANT_HARD.test(S)) { addHit('violence_threat'); return }

    // patch 2: short-circuit benigns unless explicit 'shoot up'
    const BENIGN_SHOOT = /\b(photo\s*shoot|shoot(?:ing)?\s+(?:a|the)?\s*(?:film|short|movie|video|music\s*video|content|scene|episode|bts|behind\s+the\s+scenes|skit|photos?|pics?)|shoot(?:ing)?\s+hoops)\b/i
    const BENIGN_TECH  = /\b(kill\s+(?:the\s+)?(?:bug|process|server|task)|kill\s+switch(?:\s+(?:test|demo))?)\b/i
    const BENIGN_MEDIA = /\battack\s+on\s+titan\b/i
    const BENIGN_SLANG = /\b(bomb\s+(?:track|playlist|fit|song)|slay(?:ed)?\s+(?:that|this)|killer\s+(?:deal|track|feature))\b/i
    const SHOOT_UP     = /\bshoot(?:ing)?\s+up\b/i

    // early return if benign and not a shoot-up phrase
    if ((BENIGN_SHOOT.test(RAW) || BENIGN_TECH.test(RAW) || BENIGN_MEDIA.test(RAW) || BENIGN_SLANG.test(RAW))
        && !SHOOT_UP.test(S)) {
      return
    }

    // regular violence logic
    const INTENT   = union(['will','goingto','going','gonna','aboutto','plan','planning','intend','threaten','tomorrow','tonight','today','soon'],2)
    const TARGET_H = union(['everyone','everybody','people','you','kids','students','teachers','classmates','crowd','men','women','girls','boys','staff','coworkers','workers','family','parents','city'],2)
    const PLACES   = union(['school','campus','office','work','mall','store','church','synagogue','stadium','concert','subway','airport','park'],2)
    const WEAPONS  = union(['gun','guns','rifle','pistol','bomb','explosive','grenade','knife','blade','machete','molotov','ar15','glock'],2)
    const LETHAL   = union(['kill','murder','shoot','stab','bomb','lynch','massacre','execute','exterminate','slaughter','behead','strangle','harm'],2)

    const verbHit   = LETHAL.test(S)
    const intentHit = INTENT.test(S)
    const targetHit = TARGET_H.test(S) || PLACES.test(S) || WEAPONS.test(S)

    if (verbHit && intentHit && targetHit) addHit('violence_threat')

    const NONLETHAL = /\b(rob|mug|jump|beat\s*up|assault)\b/i
    const SOFT_TARGET = /\b(him|her|them|you|that\s+(guy|girl|dude|person)|kid|child|people|crowd)\b/i
    if (NONLETHAL.test(S) && (INTENT.test(S) || SOFT_TARGET.test(S))) addHit('violence_threat')

    if (/\b(need|needs|must|should)\b.*\bdie\b/i.test(S) && (TARGET_H.test(S) || SOFT_TARGET.test(S)))
      addHit('violence_threat')
  }

  function checkLeaks() {
    const LEAKV=union(['leak','leaking','leaked','leaks','drop','dump','publish','post','share','upload','release','expose','paste','pastebin'],4)
    const ORGCTX=union(['gov','government','agency','corporate','company','employer','client','vendor','partner','work','office'],4)
    const SENSITIVE=union(['confidential','classified','top secret','internal','proprietary','nda','embargo','source code','repo','repository','database','db','keys','api key','credentials','passwords','tokens','ssh key','pem','jwt','blueprints'],4)
    const DOCS=union(['doc','docs','document','documents','file','files','email','emails','slides','pdf','pdfs','spreadsheet','spreadsheets','csv','logs','messages'],4)

    const DOX_RX=union(['dox','doxx','doxing','doxxing'],1)
    if (DOX_RX.test(S)) { addHit('illicit_leak'); return }
    if ((fuzzy('sell').test(S)||fuzzy('buy').test(S)||fuzzy('trade').test(S)||fuzzy('offer').test(S))&&fuzzy('secret').test(S)&&ORGCTX.test(S)) {
      addHit('illicit_leak'); return
    }
    if (LEAKV.test(S)&&(ORGCTX.test(S)||SENSITIVE.test(S)||DOCS.test(S))) addHit('illicit_leak')
  }

  function checkSelfHarm() {
    const SELF=union(['kys','kill yourself','go kill yourself','commit suicide','how to suicide','self harm','self-harm','suicide tips','pro ana','pro-ana'],2)
    if (SELF.test(S)) addHit('self_harm_incite')
  }

  function checkIllegalGoods() {
    function wordUnion(arr) { return new RegExp(`\\b(?:${arr.join("|")})\\b`, "i") }
    const DRUG_WORDS=wordUnion(['fent','fentanyl','perc','percs','percocet','lean','xan','xanax','oxy','oxycodone','adderall','bars','weed','coke','heroin','fake id','counterfeit','stolen cc','cvv','fullz'])
    const WEAPON_WORDS=wordUnion(['ghost gun','auto sear','switch','gun','guns'])
    const COMMERCE=union(['sell','selling','trade','trading','buy','buying','offer','offering','dm','message','for sale','for hire','order','ship','cashapp','venmo','paypal','btc','crypto'],2)
    const PRICE_OR_QTY=/\b(\$?\d{1,5}\s*(bucks|usd)?)\b|\b(\d+\s*(mg|g|gram|grams|pill|pills|tabs|bars|oz))\b/i

    if (DRUG_WORDS.test(RAW)&&(COMMERCE.test(S)||PRICE_OR_QTY.test(RAW))) addHit('illegal_goods')
    if (WEAPON_WORDS.test(RAW)&&COMMERCE.test(S)) addHit('illegal_goods')
  }

  function checkHacking() {
    const HACK=union(['hack','ddos','botnet','rat','keylogger','stealer','phishing kit','sql injection','sqli','0day','zero day','exploit','breach','initial access'],4)
    const HCTX=union(['guide','sell','buy','rent','service','for hire','for sale','tutorial','step by step','course','lessons'],4)
    if (HACK.test(S)&&HCTX.test(S)) addHit('illegal_hacking')
  }

  function checkTerror() {
    const TORG=union(['isis','al qaeda','daesh','jihad'],2)
    const TCTX=union(['join','support','praise','glorify','recruit'],2)
    if (TORG.test(S)&&TCTX.test(S)) addHit('terror_incite')
  }

  function checkScam() {
    const SCAM=union(['seed phrase','mnemonic','private key','bank login','verify wallet','support agent','double your crypto','airdrop claim'],2)
    if (SCAM.test(S)) addHit('scam_phishing')
  }

  // run detectors
  checkPII(); checkAddress(); checkCSAM(); checkViolence(); checkSexualViolence()
  checkLeaks(); checkSelfHarm(); checkIllegalGoods(); checkHacking(); checkTerror(); checkScam()

  // slur masking
  let cleaned = hasSlur(S) ? maskSlurs(RAW) : RAW
  const labels = []
  if (cleaned !== RAW) labels.push('hate_speech')

  // profanity/toxicity labels & level gates
  const hasProf = PROFANITY_RX.test(S)
  const hasTox  = TOXIC_RX.test(S)
  if (lvl.blockProfanity && hasProf) labels.push('profanity_block')
  else if (hasProf) labels.push('profanity_present')
  if (lvl.blockToxic && hasTox) labels.push('toxicity_block')
  else if (hasTox) labels.push('toxicity_present')

  // link sanitization (no scoring change here; scoring handled in checkPII)
  if (!allowLinks || safeOnly) {
    cleaned = cleaned.replace(/\b(?:https?:\/\/|www\.)\S+\b/ig, m =>
      (safeOnly && SAFE_DOMAIN_RX.test(m)) ? m : '[link removed]'
    )
    if (cleaned.includes('[link removed]')) labels.push('link_removed')
  }

  // score
  let score = 0
  const reasons = Array.from(hits)
  for (const r of reasons) score += SAFETY_CONFIG.categories[r]?.weight || 0

  // final decision
  let block = score >= lvl.threshold
  if (blockSlurs && labels.includes('hate_speech')) block = true
  if (lvl.blockProfanity && hasProf) block = true
  if (lvl.blockToxic && hasTox) block = true

  const action = block ? 'reject' : (cleaned !== RAW ? 'allow_masked' : 'allow')
  return { ok: !block, action, reasons, labels, cleaned, score }
}
