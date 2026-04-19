// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// utils/buildLayoutMap.js
// Input: { [slotId]: { kind, deviceId?, label? } }
// Output: { [slotId]: tag }   e.g. { "L0L0S0": "cam-0", "L0L0S1": "mic-0" }

const dedupeBy = (arr, key) => {
  const m = new Map()
  for (const x of arr) m.set(key(x), x)
  return [...m.values()]
}

export function buildLayoutMap(slotAssignments = {}) {
  // bail out on empty assignments
  if (Object.keys(slotAssignments).length === 0) return {}

  const cams = []
  const mics = []
  const screens = []

  for (const [slotId, a] of Object.entries(slotAssignments)) {
    if (!a?.kind) continue
    const k = (a.kind || '').toLowerCase()
    if (/audio(?!out)/.test(k) && a.deviceId) mics.push({ slotId, deviceId: a.deviceId })
    else if (/video|cam/.test(k) && a.deviceId) cams.push({ slotId, deviceId: a.deviceId })
    else if (/display/.test(k)) screens.push({ slotId, label: a.label || '' })
  }

  const micOrder    = dedupeBy(mics,    x => x.deviceId)
  const camOrder    = dedupeBy(cams,    x => x.deviceId)
  const screenOrder = screens.slice()

  const micTags    = micOrder.map((m, i) => [m.slotId, `mic-${i}`])
  const camTags    = camOrder.map((c, i) => [c.slotId, `cam-${i}`])
  const screenTags = screenOrder.map((s, i) => [s.slotId, `screen-${i}`])

  const newObj = Object.fromEntries([...micTags, ...camTags, ...screenTags])
  return newObj
}
