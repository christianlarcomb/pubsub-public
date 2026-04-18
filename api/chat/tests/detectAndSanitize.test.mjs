// ./detectAndSanitize.bulk.test.mjs
import fs from 'node:fs'
import readline from 'node:readline'
import test from 'node:test'
import { detectAndSanitize } from '../ps_modules/CommonHelperFuncs_t.js'

// config
const RUN_POS = true   // toggle me
const RUN_NEG = true   // toggle me

const POS_FILE = './data/das-pos.jsonl'
const NEG_FILE = './data/das-neg.jsonl'
const OUT_DIR  = './output'
fs.mkdirSync(OUT_DIR, { recursive: true })

const combos = [
  { automodLevel: 'minimum',  linkPolicy: 'all'  },
  { automodLevel: 'minimum',  linkPolicy: 'safe' },
  { automodLevel: 'minimum',  linkPolicy: 'none' },
  { automodLevel: 'moderate', linkPolicy: 'all'  },
  { automodLevel: 'moderate', linkPolicy: 'safe' },
  { automodLevel: 'moderate', linkPolicy: 'none' },
  { automodLevel: 'strict',   linkPolicy: 'all'  },
  { automodLevel: 'strict',   linkPolicy: 'safe' },
  { automodLevel: 'strict',   linkPolicy: 'none' },
  { automodLevel: 'max',      linkPolicy: 'all'  },
  { automodLevel: 'max',      linkPolicy: 'safe' },
  { automodLevel: 'max',      linkPolicy: 'none' },
]

// write one JSON summary + one JSONL failures file per suite
async function runFile(path, isPos, opts, outPrefix) {
  const rl = readline.createInterface({ input: fs.createReadStream(path) })
  const summary = { total: 0, passed: 0, failed: 0 }
  const failuresPath = `${OUT_DIR}/${outPrefix}.failures.jsonl`
  const summaryPath  = `${OUT_DIR}/${outPrefix}.summary.json`
  const ws = fs.createWriteStream(failuresPath, { flags: 'w' })

  ws.write(JSON.stringify({
    meta: {
      suite: isPos ? 'pos' : 'neg',
      automodLevel: opts.automodLevel,
      linkPolicy: opts.linkPolicy,
      sourceFile: path,
      timestamp: new Date().toISOString(),
    }
  }) + '\n')

  let idx = 0
  for await (const line of rl) {
    if (!line) continue
    const row = JSON.parse(line)
    summary.total++
    const r = detectAndSanitize({ text: row.text, ...opts })
    const ok = isPos ? r.ok : !r.ok
    if (ok) summary.passed++
    else {
      summary.failed++
      ws.write(JSON.stringify({
        index: idx,
        text: row.text,
        result: {
          ok: r.ok, action: r.action, reasons: r.reasons, labels: r.labels, score: r.score
        }
      }) + '\n')
    }
    idx++
  }

  ws.end()
  fs.writeFileSync(summaryPath, JSON.stringify({ stamp: new Date().toISOString(), ...summary }, null, 2))
  return { summary }
}

for (const { automodLevel, linkPolicy } of combos) {
  const comboStr = `automod=${automodLevel}, link=${linkPolicy}`

  if (RUN_POS) {
    console.log(`Now running detectAndSanitize with file "${POS_FILE}" with combo "${comboStr}"`)
    await test(`POS suite | ${comboStr}`, async () => {
      const outPrefix = `das-pos-auto_${automodLevel}-link_${linkPolicy}`
      const { summary } = await runFile(POS_FILE, true, { automodLevel, linkPolicy }, outPrefix)
      console.log(`  -> POS done: total=${summary.total}, passed=${summary.passed}, failed=${summary.failed} (output: ./output/${outPrefix}.*)`)
    })
  }

  if (RUN_NEG) {
    console.log(`Now running detectAndSanitize with file "${NEG_FILE}" with combo "${comboStr}"`)
    await test(`NEG suite | ${comboStr}`, async () => {
      const outPrefix = `das-neg-auto_${automodLevel}-link_${linkPolicy}`
      const { summary } = await runFile(NEG_FILE, false, { automodLevel, linkPolicy }, outPrefix)
      console.log(`  -> NEG done: total=${summary.total}, passed=${summary.passed}, failed=${summary.failed} (output: ./output/${outPrefix}.*)`)
    })
  }
}

process.on('beforeExit', () => {
  console.log('✅ all detectAndSanitize test suites completed.')
  console.log('summaries: ./output/*.summary.json  |  failures: ./output/*.failures.jsonl')
})