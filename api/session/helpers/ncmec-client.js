// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { XMLParser } from 'fast-xml-parser'
import xmllint from 'xmllint-wasm'

const { validateXML, libxmlReady } = xmllint

export default class NcmecClient {
  constructor({ base, user, pass, xsdTtlMs = 6 * 60 * 60 * 1000, skipXsd = process.env.NCMEC_SKIP_XSD === '1' }) {
    if (!base || !user || !pass) throw new Error('base/user/pass required')
    this.base = base.replace(/\/+$/,'')
    this.auth = 'Basic ' + Buffer.from(`${user}:${pass}`).toString('base64')
    this.xsdTtlMs = xsdTtlMs
    this.skipXsd = skipXsd
    this._xsd = null
    this._xsdFetchedAt = 0
    this._wasmReady = libxmlReady
    this.parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '', trimValues: true })
  }

  static fromEnv() {
    const { NCMEC_BASE, NCMEC_USER, NCMEC_PASS, NCMEC_SKIP_XSD } = process.env
    return new NcmecClient({
      base: NCMEC_BASE || 'https://exttest.cybertip.org/ispws',
      user: NCMEC_USER,
      pass: NCMEC_PASS,
      skipXsd: NCMEC_SKIP_XSD === '1'
    })
  }

  // ---------- public ----------
  async preflight() {
    const status = await this._call(`${this.base}/status`, { method: 'GET' })
    if (!this.skipXsd) await this._ensureSchema() // throws if xsd missing/invalid
    return { ok: status.code === '0', status, xsd: { ok: !this.skipXsd } }
  }

  async runAll(reportDetails) {
    const pf = await this.preflight()
    if (!pf.ok) return this._fail('preflight', pf)
    return this.submitReportFlow(reportDetails)
  }

  async submitReportFlow(reportDetails) {
    const sub = await this.submitReport(reportDetails)
    if (!sub.success) return this._fail('submit', sub)

    const reportId = sub.reportId
    const results = []

    for (const f of (reportDetails.files || [])) {
      const up = await this.upload(reportId, f)
      if (!up.success) return this._fail('upload', { ...up, reportId })

      const det = await this.sendFileDetails(reportId, up, f)
      if (!det.success) return this._fail('fileinfo', { ...det, reportId })

      results.push({ fileId: up.fileId, hash: up.hash, name: up.filename })
    }

    const finishedFileIds = await this.finish(reportId).catch(err => ({ err }))
    if (finishedFileIds?.err) {
      await this.retract(reportId).catch(() => null)
      return this._fail('finish', { error: String(finishedFileIds.err), reportId })
    }

    return { success: true, payload: { reportId, results, finishedFileIds } }
  }

  async submitReport(rd) {
    const xml = this._buildReportXml(rd)
    if (!this.skipXsd) await this._validate(xml)
    const r = await this._call(`${this.base}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/xml; charset=utf-8' },
      body: xml
    })
    return { success: r.code === '0', reportId: r.reportId, resp: r }
  }

  async upload(reportId, f) {
    const buf = Buffer.isBuffer(f.buffer) ? f.buffer : Buffer.from(f.buffer)
    const filename = f.archive.fileName
    const md5 = f.hashes?.sealed?.md5

    const form = new FormData()
    form.set('id', reportId)
    form.set('file', new Blob([buf]), filename)

    const up = await this._call(`${this.base}/upload`, { method: 'POST', body: form })
    const errs = []
    if (up.code !== '0') errs.push('upload failed: ' + (up.desc || 'unknown'))
    if (up.hash && md5 && up.hash.toLowerCase() !== md5.toLowerCase()) errs.push(`upload hash mismatch: local ${md5} != remote ${up.hash}`)

    return { success: errs.length === 0, errs, fileId: up.fileId, hash: up.hash, filename, md5 }
  }

  async sendFileDetails(reportId, uploaded, f) {
    const xml = this._buildFileDetailsXml(reportId, uploaded.fileId, f, uploaded.md5, uploaded.filename)
    if (!this.skipXsd) await this._validate(xml)
    const info = await this._call(`${this.base}/fileinfo`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/xml; charset=utf-8' },
      body: xml
    })
    const success = info.code === '0'
    const errs = success ? [] : ['fileinfo failed: ' + (info.desc || 'unknown')]
    return { success, errs }
  }

  async finish(reportId) {
    const form = new FormData()
    form.set('id', reportId)
    const fin = await this._call(`${this.base}/finish`, { method: 'POST', body: form })
    if (fin.code !== '0') throw new Error('finish failed: ' + (fin.desc || 'unknown'))
    const ids = Array.isArray(fin.fileIds) ? fin.fileIds : (fin.fileIds ? [fin.fileIds] : [])
    return ids
  }

  async retract(reportId) {
    if (!reportId) return null
    const form = new FormData()
    form.set('id', reportId)
    const r = await this._call(`${this.base}/retract`, { method: 'POST', body: form })
    return { code: r.code, desc: r.desc, raw: r.xml }
  }

  // ---------- internals ----------
  async _call(url, opts = {}) {
    const res = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: this.auth } })
    const xml = await res.text()
    const data = this.parser.parse(xml) || {}
    const rootKey = Object.keys(data)[0] || ''
    const r = data[rootKey] || {}
    return {
      http: res.status,
      xml,
      code: r.responseCode?.toString() ?? null,
      desc: r.responseDescription ?? null,
      reportId: r.reportId ?? r.id ?? null,
      fileId: r.fileId ?? null,
      hash: r.hash ?? null,
      fileIds: Array.isArray(r.fileId) ? r.fileId : (r.fileIds || [])
    }
  }

  async _ensureSchema() {
    const now = Date.now()
    if (this._xsd && now - this._xsdFetchedAt < this.xsdTtlMs) return this._xsd
    const res = await fetch(`${this.base}/xsd`, { headers: { Authorization: this.auth } })
    const xsdText = await res.text()
    if (!res.ok || !/<x(sd|s):schema/i.test(xsdText)) throw new Error('xsd fetch failed or invalid')
    this._xsd = xsdText
    this._xsdFetchedAt = now
    return this._xsd
  }

  async _validate(xml) {
    await this._wasmReady
    const xsd = await this._ensureSchema()
    const { errors } = validateXML({ xml, schema: xsd })
    if (errors && errors.length) throw new Error('xsd validation failed: ' + errors.join(' | '))
    return true
  }

  _xmlEsc(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;')
  }

  _buildReportXml(rd) {
    const x = this._xmlEsc.bind(this)
    const additionalInfoParts = []

    // Add file information
    if (rd.additionalInfo?.files?.length > 0) {
      const fileInfo = rd.additionalInfo.files
        .map(f => `file: ${f.archive.fileName} | usernameAtTimeOfImageUpload: ${f.timeOfUploadMetaInfo?.username}`)
        .join('; ')
      additionalInfoParts.push(fileInfo)
    }

    // Add content session information (session when content was created)
    if (rd.additionalInfo?.contentSession) {
      const session = rd.additionalInfo.contentSession
      additionalInfoParts.push(`content-session: suid=${session.suid}, username="${session.username}"`)
    }

    // Add text information
    if (rd.additionalInfo?.text) {
      const text = rd.additionalInfo.text
      const contentParts = []

      // Add content fields that exist based on type
      if (text.type === 'content') {
        if (text.title) contentParts.push(`title="${text.title}"`)
        if (text.description) contentParts.push(`description="${text.description}"`)
      } else if (text.type === 'message') {
        if (text.text) contentParts.push(`text="${text.text}"`)
      } else if (text.type === 'user') {
        if (text.username) contentParts.push(`username="${text.username}"`)
        // TODO: add bio and colors later
        // if (text.bio) contentParts.push(`bio="${text.bio}"`)
        // if (text.colors) {
        //   contentParts.push(`colors="{primary:${text.colors.primaryColorHex},secondary:${text.colors.secondaryColorHex},name:${text.colors.nameColorHex}}"`)
        // }
      }

      const contentStr = contentParts.length > 0 ? contentParts.join(', ') : 'N/A'
      const epochField = text.type === 'user' ? 'updatedDateEpoch' : 'postedDateEpoch'
      const epochValue = text[epochField] || text.postedDateEpoch

      additionalInfoParts.push(`content-type: ${text.type} | content: ${contentStr} | meta-info: ${epochField}=${epochValue}`)
    }

    const additionalInfo = additionalInfoParts.join('; ')
    return `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="${this.base}/xsd">
  <incidentSummary>
    <incidentType>${x(rd.incidentSummary.incidentType)}</incidentType>
    <incidentDateTime>${x(rd.incidentSummary.incidentDateTime)}</incidentDateTime>
  </incidentSummary>
  <reporter>
    <reportingPerson>
      ${rd.reporter.reportingPerson.firstName ? `<firstName>${x(rd.reporter.reportingPerson.firstName)}</firstName>` : ``}
      ${rd.reporter.reportingPerson.email ? `<email>${x(rd.reporter.reportingPerson.email)}</email>` : ``}
    </reportingPerson>
  </reporter>
  <personOrUserReported>
    ${rd.personOrUserReported.userId ? `<screenName>${x(rd.personOrUserReported.userId)}</screenName>` : ``}
    ${rd.personOrUserReported.username ? `<displayName>${x(rd.personOrUserReported.username)}</displayName>` : ``}
    ${(rd.personOrUserReported.ipCaptureEvents || []).map(ipEvent => `
    <ipCaptureEvent>
      <ipAddress>${x(ipEvent.ipAddress)}</ipAddress>
      ${ipEvent.eventName ? `<eventName>${x(ipEvent.eventName)}</eventName>` : ``}
      ${ipEvent.dateTime ? `<dateTime>${x(ipEvent.dateTime)}</dateTime>` : ``}
    </ipCaptureEvent>`).join('')}
  </personOrUserReported>
  <additionalInfo>${x(additionalInfo)}</additionalInfo>
</report>`.trim()
  }

  _buildFileDetailsXml(reportId, fileId, f, md5Echo, originalName) {
    const x = this._xmlEsc.bind(this)
    return `<?xml version="1.0" encoding="UTF-8"?>
<fileDetails xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="${this.base}/xsd">
  <reportId>${x(reportId)}</reportId>
  <fileId>${x(fileId)}</fileId>
  <originalFileName>${x(originalName)}</originalFileName>
  ${f.uploader ? `<ipCaptureEvent>
    ${f.uploader.ip    ? `<ipAddress>${x(f.uploader.ip)}</ipAddress>` : ``}
    <eventName>Upload</eventName>
    ${f.uploader.tsIso ? `<dateTime>${x(f.uploader.tsIso)}</dateTime>` : ``}
  </ipCaptureEvent>` : ``}
  ${md5Echo ? `<originalFileHash hashType="MD5">${x(md5Echo)}</originalFileHash>` : ``}
  ${f.hashes?.sha256 ? `<originalFileHash hashType="SHA256">${x(f.hashes.sha256)}</originalFileHash>` : ``}
  <details>
    <nameValuePair><name>enc.algorithm</name><value>${x(f.crypto.algorithm)}</value></nameValuePair>
    <nameValuePair><name>enc.mode</name><value>${x(f.crypto.mode)}</value></nameValuePair>
    <nameValuePair><name>enc.key.b64</name><value>${x(f.crypto.keyB64)}</value></nameValuePair>
    <nameValuePair><name>enc.iv.b64</name><value>${x(f.crypto.ivB64)}</value></nameValuePair>
    ${f.crypto.kver ? `<nameValuePair><name>enc.kver</name><value>${x(f.crypto.kver)}</value></nameValuePair>` : ``}
  </details>
  <additionalInfo>offenderUsername: ${x(f.offenderUsername)}</additionalInfo>
  <additionalInfo>encrypted evidence archive attached</additionalInfo>
</fileDetails>`.trim()
  }

  _fail(stage, obj) {
    return { success: false, payload: { stage, ...obj } }
  }
}
