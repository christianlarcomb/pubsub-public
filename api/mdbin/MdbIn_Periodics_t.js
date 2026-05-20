// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import PeriodicsScheduler_t from './ps_modules/PeriodicsScheduler_t.js'
import { LogErr, LogInfo } from './ps_modules/LogMessage_t.js'
import ChargebackQueue from './models/chargeback-queue.model.js'
import User from './models/user.model.js'
import mongoose from 'mongoose'
import Long from 'long'

const __filename = 'MdbIn_Periodics_t.js'

export default
class MdbIn_Periodics_t extends PeriodicsScheduler_t {
  constructor (CONFIGURATION) {
    super(CONFIGURATION)
  }

  initialize () {
    // health check (optional): could piggyback on CommonPeriodics if needed
    // process chargebacks queue every 20s
    this.registerPeriodic({ cronTime: '*/20 * * * * *', onTick: this.processChargebacks.bind(this) })
  }

  #now () { return Math.floor(Date.now() / 1000) }

  async processChargebacks () {
    const now = this.#now()
    LogInfo('MDBIN', __filename, 'processChargebacks: begin')

    const CAP = 25
    const items = await ChargebackQueue.find({ status: { $in: ['queued','error'] }, attempts: { $lt: 10 } })
      .sort({ updated_at: 1 })
      .limit(CAP)
      .lean()

    for (const item of items) {
      try {
        await ChargebackQueue.updateOne({ buyer_uuid: item.buyer_uuid, ouid: item.ouid }, { $set: { status: 'processing' }, $inc: { attempts: 1 }, $setOnInsert: { created_at: item.created_at || now } })
        await this.#applyChargeback(item)
        await ChargebackQueue.updateOne({ buyer_uuid: item.buyer_uuid, ouid: item.ouid }, { $set: { status: 'done', updated_at: now }, $unset: { last_error: 1 } })
      } catch (err) {
        LogErr('MDBIN', __filename, 'processChargebacks: item failed', { ouid: item.ouid, err: String(err?.message || err) })
        await ChargebackQueue.updateOne({ buyer_uuid: item.buyer_uuid, ouid: item.ouid }, { $set: { status: 'error', last_error: String(err?.message || err), updated_at: now } })
      }
    }

    LogInfo('MDBIN', __filename, 'processChargebacks: done', { processed: items.length })
  }

  async #applyChargeback (item) {
    const { buyer_uuid, ouid } = item

    const session = await mongoose.startSession()
    try {
      await session.withTransaction(async () => {
        const buyer = await User.findById(buyer_uuid).session(session)
        if (!buyer) throw new Error('buyer_not_found')

        // detect type by ouid
        const gifts = buyer?.secured?.transactions?.access?.gifts || []
        const subs  = buyer?.secured?.transactions?.access?.subscriptions || []
        const bits  = buyer?.secured?.transactions?.bits || []

        const giftRow = gifts.find(t => String(t?.ouid) === String(ouid))
        const subsRow = subs.find(t => String(t?.ouid) === String(ouid))
        const bitsRow = bits.find(t => String(t?.ouid) === String(ouid))

        if (giftRow) return this.#revokeGifts({ buyer, buyer_uuid, giftRow, session })
        if (subsRow) return this.#revokeSubscription({ buyer, buyer_uuid, subsRow, session })
        if (bitsRow)  return this.#clawbackBits({ buyer, buyer_uuid, bitsRow, session })

        throw new Error('no_matching_tx_type')
      })
    } finally {
      await session.endSession()
    }
  }

  async #clawbackBits ({ buyer, buyer_uuid, bitsRow, session }) {
    const MAX_EDGES = 1000
    const stats = { edges: 0 }
    const seen = new Set()

    const bucketTotal = Math.max(0, Number(bitsRow?.content?.bits_delta || 0))
    if (!Number.isFinite(bucketTotal) || bucketTotal <= 0) throw new Error('invalid_bucket_amount')

    const inflowTs = new Date(buyer?.secured?.transactions?.bits?.find(o => String(o?.ouid) === String(bitsRow?.ouid))?.pubsub?.created_at || 0)

    const recovered = await this.#dfsClawback({ userId: buyer_uuid, remaining: bucketTotal, inflowTs, seen, stats, session })
    if (stats.edges >= MAX_EDGES) {
      LogErr('MDBIN', __filename, 'clawback reached edge cap; partial recovery', { buyer_uuid, recovered, bucketTotal })
    }
  }

  async #dfsClawback ({ userId, remaining, inflowTs, seen, stats, session }) {
    if (remaining <= 0) return 0
    if (stats.edges >= 1000) return 0

    const user = await User.findById(userId).session(session)
    if (!user) return 0

    let recovered = 0

    // Outflows after inflowTs (FIFO)
    const spends = (user?.secured?.transactions?.content || [])
      .filter(t => t?.content?.role === 'buyer' && t?.pubsub?.action === 'content_purchased' && t?.pubsub?.status === 'completed' && new Date(t?.pubsub?.created_at || 0) >= new Date(inflowTs || 0))
      .sort((a, b) => (new Date(a?.pubsub?.created_at || 0)) - (new Date(b?.pubsub?.created_at || 0)))

    for (const spend of spends) {
      if (remaining - recovered <= 0) break
      if (stats.edges >= 1000) break

      const spendOuid = String(spend?.ouid)
      const key = `${userId}:${spendOuid}`
      if (seen.has(key)) continue
      seen.add(key)

      const hostId = String(spend?.content?.ids?.host)
      const amount = Math.abs(Number(spend?.pubsub?.amount_bits || 0))
      if (!hostId || !Number.isFinite(amount) || amount <= 0) continue

      // Only fully refundable spends; skip if remaining smaller than spend
      if ((remaining - recovered) < amount) continue

      // 1) Mark this content row refunded for both buyer and host
      await User.updateOne(
        { _id: userId },
        { $set: { 'secured.transactions.content.$[row].pubsub.status': 'refunded' } },
        { arrayFilters: [ { 'row.ouid': spendOuid, 'row.content.role': 'buyer' } ], session }
      )
      await User.updateOne(
        { _id: hostId },
        { $set: { 'secured.transactions.content.$[row].pubsub.status': 'refunded' } },
        { arrayFilters: [ { 'row.ouid': spendOuid, 'row.content.role': 'host' } ], session }
      )

      // 2) Debit buyer immediately for this reversed spend (ledger entry)
      const buyerBefore = Number(user?.status?.balances?.bits || 0) - recovered
      const buyerAfter  = buyerBefore - amount
      await User.updateOne(
        { _id: userId },
        {
          $inc: { 'status.balances.bits': -amount },
          $push: {
            'secured.transactions.bits': {
              ouid: spendOuid,
              content: {
                bits_per_unit: amount,
                bits_delta: -amount,
                balance_before: buyerBefore,
                balance_after: buyerAfter,
                direction: 'debit'
              },
              pubsub: {
                created_at: new Date(),
                action: 'chargeback',
                amount_bits: -amount,
                status: 'completed',
                currency: 'bits'
              }
            }
          }
        },
        { session }
      )

      stats.edges++
      recovered += amount

      // 3) Recurse into host with liability = amount
      const spendTs = new Date(spend?.pubsub?.created_at || 0)
      const recDown = await this.#dfsClawback({ userId: hostId, remaining: amount, inflowTs: spendTs, seen, stats, session })

      // 4) After recursion, debit host for any retained portion (amount - recDown)
      const retained = amount - recDown
      if (retained > 0) {
        const hostDoc = await User.findById(hostId).session(session)
        const hostBefore = Number(hostDoc?.status?.balances?.bits || 0)
        const hostAfter  = hostBefore - retained
        await User.updateOne(
          { _id: hostId },
          {
            $inc: { 'status.balances.bits': -retained },
            $push: {
              'secured.transactions.bits': {
                ouid: spendOuid,
                content: {
                  bits_per_unit: retained,
                  bits_delta: -retained,
                  balance_before: hostBefore,
                  balance_after: hostAfter,
                  direction: 'debit'
                },
                pubsub: {
                  created_at: new Date(),
                  action: 'chargeback',
                  amount_bits: -retained,
                  status: 'completed',
                  currency: 'bits'
                }
              }
            }
          },
          { session }
        )
      }
    }

    // If some liability remains at this user (not allocated due to skipped large spends), debit it here
    const leftover = remaining - recovered
    if (leftover > 0) {
      const before = Number(user?.status?.balances?.bits || 0)
      const after  = before - leftover
      await User.updateOne(
        { _id: userId },
        {
          $inc: { 'status.balances.bits': -leftover },
          $push: {
            'secured.transactions.bits': {
              ouid: `cb_${Date.now()}`,
              content: {
                bits_per_unit: leftover,
                bits_delta: -leftover,
                balance_before: before,
                balance_after: after,
                direction: 'debit'
              },
              pubsub: {
                created_at: new Date(),
                action: 'chargeback_residual',
                amount_bits: -leftover,
                status: 'completed',
                currency: 'bits'
              }
            }
          }
        },
        { session }
      )
      recovered += leftover
    }

    return recovered
  }

  async #revokeGifts ({ buyer_uuid, giftRow, session }) {
    // mark gift transaction as refunded for buyer
    await User.updateOne(
      { _id: buyer_uuid },
      { $set: { 'secured.transactions.access.gifts.$[row].pubsub.status': 'refunded' } },
      { arrayFilters: [ { 'row.ouid': String(giftRow.ouid) } ], session }
    )

    // revoke recipients who redeemed
    const codes = giftRow?.content?.generated_access_codes || []
    for (const code of codes) {
      const rid = code?.consumed_by && String(code.consumed_by)
      if (!rid) continue

      // previous valid access level for recipient (subscriptions or prior gifts), excluding this gift
      const rec = await User.findById(rid).session(session)
      let priorLevel = -1

      // 1) recipient's own subscriptions (latest prior)
      const priorSubs = rec?.secured?.transactions?.access?.subscriptions || []
      const subLatest = priorSubs
        .filter(s => String(s?.ouid) !== String(giftRow.ouid))
        .sort((a,b)=> new Date(b?.pubsub?.created_at||0) - new Date(a?.pubsub?.created_at||0))[0]
      if (subLatest?.content?.level !== undefined) priorLevel = Number(subLatest.content.level)

      // 2) prior gifts redeemed by recipient from other buyers (latest by created_at)
      const agg = await User.aggregate([
        { $unwind: '$secured.transactions.access.gifts' },
        { $set: { gift: '$secured.transactions.access.gifts' } },
        { $match: { 'gift.ouid': { $ne: String(giftRow.ouid) }, 'gift.pubsub.status': 'completed' } },
        { $unwind: '$gift.content.generated_access_codes' },
        { $match: { 'gift.content.generated_access_codes.consumed_by': Long.fromString(rid) } },
        { $sort: { 'gift.pubsub.created_at': -1 } },
        { $limit: 1 },
        { $project: { level: '$gift.content.generated_access_codes.level' } }
      ]).session(session)
      const giftLatestLevel = agg?.[0]?.level
      if (giftLatestLevel !== undefined && giftLatestLevel !== null) {
        priorLevel = Number(giftLatestLevel)
      }

      await User.updateOne(
        { _id: rid },
        { $set: { 'status.access.level': priorLevel, 'status.access.expirationEpoch': -1 } },
        { session }
      )

      // TODO: emit recipient notification of access revocation
    }
  }

  async #revokeSubscription ({ buyer, buyer_uuid, subsRow, session }) {
    // mark subscription row refunded
    await User.updateOne(
      { _id: buyer_uuid },
      { $set: { 'secured.transactions.access.subscriptions.$[row].pubsub.status': 'refunded' } },
      { arrayFilters: [ { 'row.ouid': String(subsRow.ouid) } ], session }
    )

    // downgrade buyer access to previous valid or guest (-1)
    const subs = (buyer?.secured?.transactions?.access?.subscriptions || [])
      .filter(s => String(s?.ouid) !== String(subsRow.ouid))
      .sort((a,b)=> new Date(b?.pubsub?.created_at||0) - new Date(a?.pubsub?.created_at||0))
    const priorLevel = subs?.[0]?.content?.level ?? -1

    await User.updateOne(
      { _id: buyer_uuid },
      { $set: { 'status.access.level': Number(priorLevel), 'status.access.expirationEpoch': -1 } },
      { session }
    )

    // TODO: emit buyer notification of subscription revocation
  }
}


