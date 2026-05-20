// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { normalizeSnowflakeId } from '../ps_modules/CommonHelperFuncs_t.js'

export class SearchEngine {
  constructor({ storage, fieldMap = {}, weights = {}, boosts = {} } = {}) {
    if (!storage) throw new Error('SearchEngine: storage is required')
    this.storage = storage

    // explicit default maps (override via fieldMap in your node ctor)
    this.map = {
      user: {
        id: 'REPLACE',
        username: 'REPLACE',
        createdAt: 'REPLACE',
        updatedAt: 'REPLACE'
      },
      content: {
        // identity
        id: 'REPLACE',
        authorId: 'REPLACE',

        // text
        title: 'REPLACE',
        description: 'REPLACE',

        // attributes
        tags: 'REPLACE',
        type: 'REPLACE',
        nsfw: 'REPLACE',
        visibility: 'REPLACE',
        chatRestricted: 'REPLACE',
        language: 'REPLACE',

        // moderation
        isSuspended: 'REPLACE',

        // monetization / access
        ppv: 'REPLACE',
        accessLevel: 'REPLACE',

        // metrics (kept but not ranked)
        views: 'REPLACE',
        likes: 'REPLACE',
        viewsPerHour: 'REPLACE',

        // timestamps
        createdAt: 'REPLACE',
        updatedAt: 'REPLACE',
        expireAt: 'REPLACE'
      },
      ...fieldMap
    }

    // lexical weights
    this.weights = { username: 3, title: 2, description: 1, meta: 0.6, tags: 0.5, ...weights }

    // boosts (no popularity/trend)
    this.boosts = {
      freshnessHalfLifeDays: 7,
      type: { stream: 1.15, group: 1.0 },
      nsfw: 0.85,
      chatRestricted: 0.9,
      ...boosts
    }

    // bias presets (merged into boosts per call)
    this.presets = {
      balanced:    { freshnessHalfLifeDays: 7 },
      fresh:       { freshnessHalfLifeDays: 2 },
      exploratory: { freshnessHalfLifeDays: 7, nsfw: 1.0 }
    }

    // index stores
    this.docs = new Map()            // id -> index doc { ...queryDoc, _ref, _len }
    this.docCount = 0
    this.totalLen = 0

    this.postingsByField = new Map() // `${field}:${term}` -> Map(docId -> tf)
    this.termTrie = new Map()
    this.usernameTrie = new Map()
    this.termPopByField = new Map()

    this._idByHandle = new Map()     // 'steph' -> 'uuid-123'
    this._handleById = new Map()     // 'uuid-123' -> 'steph'
    this.docsByAuthor = new Map()    // authorKey -> Set(contentIndexIds)

    this._lastSig = null
  }

  // ---------- PUBLIC API ----------
  search(q, {
    limit = 8,
    now = Date.now(),
    filters,                     // unified filters object (prefs + ad-hoc)
    weights,                     // per-call lexical overrides (optional)
    biasPreset = 'balanced'      // affects boosts only
  } = {}) {
    this._ensureFresh()
    const { scope, scopes, terms, filters: qf, tags } = this._parseQuery(q)
    const merged = { ...(filters || {}), ...(qf || {}) }
    if (tags?.length) merged.tags = tags

    const bias = this.presets[biasPreset] || this.presets.balanced
    const localWeights = weights ? { ...this.weights, ...weights } : this.weights

    if (scopes.length > 1) {
      return this._searchMultiAuthorScoped(scopes, terms, { limit, now, filters: merged, weights: localWeights, bias })
    }

    if (scope) {
      const authorId = this._resolveHandleToId(scope) || '__no_such_author__'
      return this._searchAuthorScoped(authorId, terms, { limit, now, filters: merged, weights: localWeights, bias })
    }

    if (!terms.length) return this.feed({ limit, now, filters: merged, biasPreset })
    return this._searchGlobal(terms, { limit, now, filters: merged, weights: localWeights, bias })
  }

  searchAll(q, {
    now = Date.now(),
    filters,
    weights,
    biasPreset = 'balanced'
  } = {}) {
    return this.search(q, { limit: Infinity, now, filters, weights, biasPreset })
  }

  feed({
    limit = 8,
    now = Date.now(),
    filters,
    biasPreset = 'balanced'
  } = {}) {
    this._ensureFresh()
    const bias = this.presets[biasPreset] || this.presets.balanced
    const isLimited = Number.isFinite(limit)

    const out = []
    for (const [id, d] of this.docs) {
      if (d.isUser) continue
      if (!d || this._isExpired(d.expireAt, now)) continue
      if (!this._passFilters(d, filters)) continue
      const entry = { id, score: this._applyBoosts(d, 1, now, bias), doc: d._ref }
      if (isLimited) this._pushTopRanked(out, entry, limit)
      else out.push(entry)
    }
    if (!isLimited) out.sort((a, b) => b.score - a.score || (String(a.id) > String(b.id) ? 1 : (String(a.id) < String(b.id) ? -1 : 0)))
    return out
  }

  feedAll({
    now = Date.now(),
    filters,
    biasPreset = 'balanced'
  } = {}) {
    return this.feed({ limit: Infinity, now, filters, biasPreset })
  }

  getUserProfile(q) {
    this._ensureFresh()
    const raw = String(q || '').trim()
    if (!raw) return null
    const handle = raw.startsWith('@') ? raw.slice(1) : raw
    const uid = this._idByHandle.get(handle.toLowerCase())
    if (!uid) return null

    const users = this.storage.Users || []
    const userIdPath = this.map.user.id
    return users.find(us => normalizeSnowflakeId(this._get(us, userIdPath)) === normalizeSnowflakeId(uid)) || null
  }

  suggest(prefix, { limit = 6, userLimit = 4, contentLimit = 6, now = Date.now() } = {}) {
    this._ensureFresh()
    const q = this._norm(prefix).trim()
    if (!q) return []

    const out = []

    // usernames
    const wantUsers = (q[0] === '@') ? q.slice(1) : q
    if (wantUsers) {
      const handles = this._collectFromTrie(this.usernameTrie, wantUsers).slice(0, userLimit)
      for (const h of handles) {
        const uid = this._idByHandle.get(h)
        if (!uid) continue
        out.push({ type: 'user', id: uid, display: '@' + h })
      }
    }

    // content (titles only) — cheap scan with early caps
    const re = new RegExp(`(^|\\s)${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i')
    const contentHits = []
    let scanned = 0
    for (const [, d] of this.docs) {
      if (!d || d.isUser) continue
      if (this._isExpired(d.expireAt, now)) continue
      if (d.visibility === 'unlisted' || d.visibility === 'invite') continue

      const title = String(d.title || '')
      if (!title) continue
      const tnorm = this._norm(title)

      let match = 0
      if (tnorm.startsWith(q)) match = 2
      else if (re.test(tnorm)) match = 1
      else continue

      const ageDays = Math.max(0, (now - (d.createdAt || now)) / 86400000)
      const recency = Math.pow(2, -ageDays / (this.boosts.freshnessHalfLifeDays || 7))

      contentHits.push({
        type: 'content',
        id: String(d.id).replace(/^content_/, ''),
        authorId: d.authorId,
        display: title,
        _score: match * 10 + recency
      })

      scanned++
      if (scanned >= 2000) break
    }

    contentHits.sort((a, b) => b._score - a._score || a.display.length - b.display.length)
    for (const item of contentHits.slice(0, contentLimit)) out.push(item)
    return out.slice(0, limit)
  }

  // ---------- INTERNAL SEARCH ----------
  _searchGlobal(terms, { limit, now, filters, weights, bias }) {
    const avgdl = this.docCount ? this.totalLen / this.docCount : 1
    const k1 = 1.2, b = 0.75

    const expanded = this._expandTypos(terms)
    const cand = new Set()
    for (const f of ['username', 'title', 'description', 'meta', 'tags']) {
      for (const t of expanded) {
        const m = this.postingsByField.get(`${f}:${t}`)
        if (!m) continue
        for (const id of m.keys()) {
          const d = this.docs.get(id)
          if (!d?.isUser) cand.add(id)
        }
      }
    }

    const out = []
    for (const id of cand) {
      const d = this.docs.get(id)
      if (!d || this._isExpired(d.expireAt, now)) continue
      if (!this._passFilters(d, filters)) continue

      let score = 0
      for (const f of ['username', 'title', 'description', 'meta', 'tags']) {
        const w = (weights?.[f] ?? this.weights[f]) || 1
        let sF = 0
        for (const t of terms) {
          const m = this.postingsByField.get(`${f}:${t}`)
          if (!m) continue
          const tf = m.get(id) || 0
          if (!tf) continue
          const df = m.size
          const idf = Math.log(1 + (this.docCount - df + 0.5) / (df + 0.5))
          const denom = tf + k1 * (1 - b + b * (d._len / avgdl))
          sF += idf * ((tf * (k1 + 1)) / denom)
        }
        score += w * sF
      }

      out.push({ id, score: this._applyBoosts(d, score, now, bias), doc: d._ref })
    }

    out.sort((a, b) => b.score - a.score || (String(a.id) > String(b.id) ? 1 : (String(a.id) < String(b.id) ? -1 : 0)))
    return out.slice(0, limit)
  }

  _searchMultiAuthorScoped (scopeHandles, terms, opts) {
    const pool = new Set()
    for (const h of scopeHandles) {
      const authorId = this._resolveHandleToId(h)
      if (!authorId) continue
      const key = String(authorId).toLowerCase()
      const sub = this.docsByAuthor.get(key)
      if (sub) for (const id of sub) pool.add(id)
    }
    return this._searchDocIdPool(pool, terms, opts)
  }

  _searchAuthorScoped (authorIdRaw, terms, opts) {
    const key = String(authorIdRaw || '').toLowerCase()
    const pool = this.docsByAuthor.get(key) || new Set()
    return this._searchDocIdPool(pool, terms, opts)
  }

  _searchDocIdPool (pool, terms, { limit, now, filters, weights, bias }) {
    if (!pool.size) return []

    if (!terms.length) {
      const isLimited = Number.isFinite(limit)
      const ranked = []
      for (const id of pool) {
        const d = this.docs.get(id)
        if (!d || this._isExpired(d.expireAt, now)) continue
        if (!this._passFilters(d, filters)) continue
        const entry = { id, score: this._applyBoosts(d, 1, now, bias), doc: d._ref }
        if (isLimited) this._pushTopRanked(ranked, entry, limit)
        else ranked.push(entry)
      }
      if (!isLimited) ranked.sort((a, b) => b.score - a.score || (String(a.id) > String(b.id) ? 1 : (String(a.id) < String(b.id) ? -1 : 0)))
      return ranked
    }

    const avgdl = this.docCount ? this.totalLen / this.docCount : 1
    const k1 = 1.2, b = 0.75
    const expanded = this._expandTypos(terms)

    const cand = new Set()
    for (const f of ['username', 'title', 'description', 'meta', 'tags']) {
      for (const t of expanded) {
        const m = this.postingsByField.get(`${f}:${t}`)
        if (!m) continue
        for (const id of m.keys()) if (pool.has(id)) cand.add(id)
      }
    }

    const out = []
    for (const id of cand) {
      const d = this.docs.get(id)
      if (!d || this._isExpired(d.expireAt, now)) continue
      if (!this._passFilters(d, filters)) continue

      let score = 0
      for (const f of ['username', 'title', 'description', 'meta', 'tags']) {
        const w = (weights?.[f] ?? this.weights[f]) || 1
        let sF = 0
        for (const t of terms) {
          const m = this.postingsByField.get(`${f}:${t}`)
          if (!m) continue
          const tf = m.get(id) || 0
          if (!tf) continue
          const df = m.size
          const idf = Math.log(1 + (this.docCount - df + 0.5) / (df + 0.5))
          const denom = tf + k1 * (1 - b + b * (d._len / avgdl))
          sF += idf * ((tf * (k1 + 1)) / denom)
        }
        score += w * sF
      }

      out.push({ id, score: this._applyBoosts(d, score, now, bias), doc: d._ref })
    }

    out.sort((a, b) => b.score - a.score || (String(a.id) > String(b.id) ? 1 : (String(a.id) < String(b.id) ? -1 : 0)))
    return out.slice(0, limit)
  }

  // ---------- BOOSTS ----------
  _compareRanked(a, b) {
    if (b.score !== a.score) return b.score - a.score
    if (String(a.id) === String(b.id)) return 0
    return String(a.id) > String(b.id) ? 1 : -1
  }

  _pushTopRanked(out, entry, limit) {
    if (!Number.isFinite(limit) || limit <= 0) return

    if (out.length === 0) {
      out.push(entry)
      return
    }

    if (out.length >= limit && this._compareRanked(entry, out[out.length - 1]) >= 0) {
      return
    }

    let insertAt = out.findIndex(existing => this._compareRanked(entry, existing) < 0)
    if (insertAt === -1) insertAt = out.length
    out.splice(insertAt, 0, entry)

    if (out.length > limit) {
      out.pop()
    }
  }

  _applyBoosts(d, baseScore, now, bias = this.presets.balanced) {
    const merged = { ...this.boosts, ...bias }

    // freshness decay
    const half = merged.freshnessHalfLifeDays || 7
    const ageDays = Math.max(0, (now - (d.createdAt || now)) / 86400000)
    const freshness = Math.pow(2, -ageDays / half)

    // soft content-type bias (user filtering is in _passFilters)
    const typeBoost = merged.type?.[String(d.type || 'group').toLowerCase()] ?? 1

    // soft penalties
    const nsfwBoost = d.nsfw ? (merged.nsfw ?? 1) : 1
    const chatResBoost = d.chatRestricted ? (merged.chatRestricted ?? 1) : 1

    return baseScore * freshness * typeBoost * nsfwBoost * chatResBoost
  }

  // ---------- FILTERS ----------
  _passFilters(d, f = {}) {
    // inline normalize
    const F = {
      allowInvite: !!f.allowInvite,

      // fixed-set prefs (now just filters)
      nsfwMode: f.nsfwMode ?? 'none',            // 'none' | 'mixed' | 'all'
      typeMode: f.typeMode ?? 'all',             // 'all' | 'group' | 'stream'
      ppvMode: f.ppvMode ?? 'mixed',             // 'none' | 'mixed' | 'all'
      access: f.access ?? { mode: 'all' },       // {mode:'all'|'available', level:number}
      language: f.language ?? 'en',

      // ad-hoc
      tags: Array.isArray(f.tags) ? f.tags : [] // not used
    }

    // hard exclusions
    if (d.visibility === 'unlisted') return false
    if (d.visibility === 'invite' && !F.allowInvite) return false

    // language (hard)
    if (F.language && String(d.language || '').toLowerCase() !== String(F.language).toLowerCase()) return false

    // nsfw: 'none' → exclude nsfw, 'all' → only nsfw, 'mixed' → ignore
    if (F.nsfwMode === 'none' && d.nsfw) return false
    if (F.nsfwMode === 'all'  && !d.nsfw) return false

    // type
    if (F.typeMode !== 'all' && String(d.type).toLowerCase() !== String(F.typeMode).toLowerCase()) return false

    // ppv
    if (F.ppvMode === 'none' && d.ppv) return false
    if (F.ppvMode === 'all'  && !d.ppv) return false

    // access (simple compare when enabled)
    if (F.access?.mode === 'available') {
      if (Number(F.access.level) < Number(d.accessLevel)) return false
    }

    // tags (all must be present)
    if (F.tags.length) {
      const have = new Set((d.tags || []).map(x => this._norm(x)))
      for (const t of F.tags) if (!have.has(this._norm(t))) return false
    }

    return true
  }

  // ---------- FRESHNESS ----------
  _ensureFresh() {
    const sig = this._signature()
    if (sig === this._lastSig) return
    this._rebuildFromStorage()
    this._lastSig = sig
  }

  _signature() {
    const users = this.storage.Users || []
    const content = this.storage.Content || []
    const ver = this.storage.ContentVersion || this.storage.SearchVersion
    if (typeof ver === 'number' || typeof ver === 'string') return `v|${ver}|u${users.length}|c${content.length}`

    // fallback: include latest updatedAt across users + content
    let maxUserU = 0
    for (const u of users) {
      const t = Number(this._get(u, this.map.user.updatedAt)) || Number(this._get(u, this.map.user.createdAt)) || 0
      if (t > maxUserU) maxUserU = t
    }
    let maxContentU = 0
    for (const c of content) {
      const t = Number(this._get(c, this.map.content.updatedAt)) || Number(this._get(c, this.map.content.createdAt)) || 0
      if (t > maxContentU) maxContentU = t
    }
    return `u${users.length}|c${content.length}|mu${maxUserU}|mc${maxContentU}`
  }

  // ---------- REBUILD ----------
  _rebuildFromStorage() {
    // wipe
    this.docs.clear()
    this.postingsByField.clear()
    this.termTrie.clear()
    this.usernameTrie.clear()
    this.termPopByField.clear()
    this._idByHandle.clear()
    this._handleById.clear()
    this.docsByAuthor.clear()
    this.docCount = 0
    this.totalLen = 0

    const users = this.storage.Users || []
    const content = this.storage.Content || []
    const now = Date.now()

    // users
    for (const u of users) {
      const uid = this._asText(this._get(u, this.map.user.id))
      const handle = this._norm(this._asText(this._get(u, this.map.user.username)))
      const accessLevel = this._get(u, this.map.user.accessLevel)
      if (!uid || !handle) continue

      this._idByHandle.set(handle, uid)
      this._handleById.set(uid, handle)

      this._addDoc({
        queryDoc: {
          id: `user_${normalizeSnowflakeId(uid)}`,
          isUser: true,
          username: handle,
          title: null,
          description: null,
          tags: null,
          type: 'user',
          nsfw: null,
          ppv: null,
          visibility: null,
          chatRestricted: null,
          language: null,
          accessLevel,
          views: null,
          likes: null,
          viewsPerHour: null,
          createdAt: Number(this._get(u, this.map.user.createdAt)) || now,
          expireAt: now + 365 * 864e5
        },
        dbDoc: u
      })
    }

    // content
    const m = this.map.content
    for (const c of content) {
      const rawId = this._asText(this._get(c, m.id))
      const authorId = this._asText(this._get(c, m.authorId))
      if (!rawId || !authorId) continue

      const isSuspended = !!this._get(c, m.isSuspended)
      if (isSuspended) continue

      const visibility = this._asText(this._get(c, m.visibility)) || 'public'
      if (visibility === 'unlisted') continue

      const createdAt = Number(this._get(c, m.createdAt)) || now
      const updatedAt = Number(this._get(c, m.updatedAt)) || createdAt
      const expireAt = Number(this._get(c, m.expireAt)) || (now + 7 * 864e5)

      const title = this._asText(this._get(c, m.title) || '')
      const description = this._asText(this._get(c, m.description) || '')
      const type = this._asText(this._get(c, m.type)) || 'group'
      const nsfw = !!this._get(c, m.nsfw)
      const chatRestricted = !!this._get(c, m.chatRestricted)
      const language = this._asText(this._get(c, m.language)) || 'REPLACE'

      const ppv = !!this._get(c, m.ppv)
      const accessLevelRaw = this._get(c, m.accessLevel)
      const accessLevel = Number(accessLevelRaw)

      const views = Number(this._get(c, m.views)) || 0
      const likes = Number(this._get(c, m.likes)) || 0
      const viewsPerHour = Number(this._get(c, m.viewsPerHour)) || 0

      const handle = this._handleById.get(String(authorId)) || ''

      this._addDoc({
        queryDoc: {
          id: `content_${normalizeSnowflakeId(rawId)}`,
          isUser: false,
          authorKey: String(authorId).toLowerCase(),
          authorId,
          username: handle,
          title,
          description,
          tags: [],            // wire up later if you add tags
          type,
          nsfw,
          ppv,
          visibility,
          chatRestricted,
          language,
          accessLevel: Number.isFinite(accessLevel) ? accessLevel : 0,
          views,
          likes,
          viewsPerHour,
          createdAt,
          updatedAt,
          expireAt
        },
        dbDoc: c
      })
    }
  }

  // ---------- ADD DOC ----------
  _addDoc({ queryDoc, dbDoc }) {
    const doc = queryDoc
    if (!doc?.id) return

    // tokenize
    const tok = this._tokensForDoc(doc)
    const len = Math.max(
      1,
      tok.username.length + tok.title.length + tok.description.length + tok.meta.length + tok.tags.length
    )

    // per-field postings
    for (const f of ['username', 'title', 'description', 'meta', 'tags']) {
      const tf = new Map()
      for (const t of tok[f]) tf.set(t, (tf.get(t) || 0) + 1)
      for (const [t, freq] of tf) {
        const key = `${f}:${t}`
        let m = this.postingsByField.get(key)
        if (!m) { m = new Map(); this.postingsByField.set(key, m); this._trieInsert(this.termTrie, t) }
        m.set(doc.id, freq)
        this._bump(`${f}:${t}`)
      }
    }

    // store index doc + real ref
    this.docs.set(doc.id, { ...doc, _len: len, _ref: dbDoc })
    this.docCount++
    this.totalLen += len

    // user username trie
    if (doc.isUser) {
      const handle = (doc.username || '').toLowerCase()
      if (handle) this._trieInsert(this.usernameTrie, handle)
      return
    }

    // author pool
    const key = String(doc.authorKey || doc.authorId || '').toLowerCase()
    if (key) {
      let set = this.docsByAuthor.get(key)
      if (!set) { set = new Set(); this.docsByAuthor.set(key, set) }
      set.add(doc.id)
    }
  }

  // ---------- TOKENS / TRIES ----------
  _tokensForDoc(d) {
    const username = this._tokenize(d.username || '')
    const title = this._tokenize(d.title || '')
    const description = this._tokenize(d.description || '')

    const meta = []
    if (d.nsfw) meta.push('nsfw')
    if (d.chatRestricted) meta.push('chat-restricted')
    if (d.type) meta.push(`type_${String(d.type).toLowerCase()}`)
    if (d.createdAt) {
      const ageDays = Math.max(0, (Date.now() - d.createdAt) / 86400000)
      if (ageDays <= 1) meta.push('new')
      else if (ageDays <= 7) meta.push('recent')
      else meta.push('older')
    }

    const tags = Array.isArray(d.tags) ? d.tags.map(x => this._norm(x)).filter(Boolean) : []
    return { username, title, description, meta, tags }
  }

  _expandTypos(terms) {
    if (!terms.length) return terms
    const exp = new Set(terms)
    const last = terms[terms.length - 1]
    for (const t of this._trieCollect(this.termTrie, last)) exp.add(t)
    return [...exp]
  }

  _trieInsert(root, term) {
    let node = root
    for (const ch of term) {
      if (!node.has(ch)) node.set(ch, new Map())
      node = node.get(ch)
    }
    node.set('#', true)
  }

  _collectFromTrie(root, prefix) {
    let node = root
    for (const ch of prefix) { node = node.get(ch); if (!node) return [] }
    const out = []
    const dfs = (n, path) => {
      if (n.has('#')) out.push(path)
      for (const [ch, nxt] of n) if (ch !== '#') dfs(nxt, path + ch)
    }
    dfs(node, prefix)
    return out
  }
  _trieCollect(root, prefix) { return this._collectFromTrie(root, prefix) }

  _tokenize(s) { return this._norm(s).split(/[^a-z0-9_]+/).filter(Boolean) }

  _norm(s) {
    const str = String(s ?? '')
    try { return str.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase() }
    catch { return str.toLowerCase() }
  }

  _bump(k) { this.termPopByField.set(k, (this.termPopByField.get(k) || 0) + 1) }

  _isExpired(expireAt, now = Date.now()) {
    const expiration = Number(expireAt)
    if (!Number.isFinite(expiration) || expiration === -1) return false
    return expiration <= now
  }

  _asText(v) {
    if (Array.isArray(v)) return v.map(x => this._asText(x)).filter(Boolean).join(' ')
    if (v && typeof v === 'object') {
      const cand = v.content ?? v.text ?? v.value
      return cand != null ? String(cand) : ''
    }
    if (v == null) return ''
    return String(v)
  }

  _get(obj, path) {
    if (!obj || !path) return undefined
    if (typeof path === 'function') return path(obj)
    if (typeof path !== 'string') return undefined
    if (!path.includes('.')) return obj[path]
    const parts = path.split('.')
    let cur = obj
    for (const p of parts) { if (cur == null) return undefined; cur = cur[p] }
    return cur
  }

  _docLen(d) {
    const t = this._tokensForDoc(d)
    return Math.max(1, t.username.length + t.title.length + t.description.length + t.meta.length + t.tags.length)
  }

  _resolveHandleToId(handle) {
    if (!handle) return null
    return this._idByHandle.get(String(handle).toLowerCase()) || null
  }

  // parses "@user cats #tag" → scope + scopes + terms + tags (filters placeholder kept empty)
  _parseQuery(q) {
    const raw = String(q || '').trim()
    if (!raw) return { scope: null, scopes: [], terms: [], filters: {}, tags: [] }

    const parts = raw.split(/\s+/)
    let scope = null
    const scopes = []
    const seenScope = new Set()
    const terms = []
    const tags = []

    for (const p of parts) {
      if (p.startsWith('@')) {
        const h = p.slice(1)
        if (!h) continue
        const key = h.toLowerCase()
        if (!seenScope.has(key)) {
          seenScope.add(key)
          scopes.push(key)
        }
        scope = key
      } else if (p.startsWith('#')) tags.push(p.slice(1).toLowerCase())
      else terms.push(p.toLowerCase())
    }

    return { scope, scopes, terms, filters: {}, tags }
  }
}
