// Offline experiment only. The test driver supplies a private fixture directory.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

function fail(error, details = {}) {
  throw { error, ...details }
}

function dateOf(input) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input)) fail('invalid_date')
  const d = new Date(input + 'T00:00:00Z')
  if (!Number.isFinite(d.getTime()) || !d.toISOString().startsWith(input + 'T')) fail('invalid_date')
  return input
}

function parseShare(text) {
  const dates = [...text.matchAll(/\b(?:(\d{2})\.(\d{2})\.(\d{4})|(\d{4}-\d{2}-\d{2}))\b/g)]
  const blocks = [...text.matchAll(/[\u2800-\u28ff]+(?:[ \t\r\n]+[\u2800-\u28ff]+)*/g)]
  if (dates.length > 1 || blocks.length > 1) fail('ambiguous_share')
  if (!dates.length || !blocks.length) fail('incomplete_share')
  const [,day,month,year,iso] = dates[0]
  const claims = {}
  for (const [field, re] of [
    ['score', /\b(\d+)\s+Punkte?\b/gu],
    ['wordCount', /\b(\d+)\s+(?:Wörter|Wort)\b/gu],
    ['isogramCount', /\b(\d+)\s+Isogramme?\b/gu],
  ]) {
    const matches = [...text.matchAll(re)]
    if (matches.length === 1) claims[field] = Number(matches[0][1])
  }
  return [dateOf(iso ?? [year,month,day].join('-')), blocks[0][0], claims]
}

function inputs(args) {
  if (!args.length) return parseShare(readFileSync(0,'utf8'))
  if (args.length !== 4 || new Set([args[0],args[2]]).size !== 2 ||
      ![args[0],args[2]].every(f => ['--date','--fingerprint'].includes(f))) fail('invalid_arguments')
  const fields = new Map([[args[0],args[1]],[args[2],args[3]]])
  return [dateOf(fields.get('--date')), fields.get('--fingerprint'), {}]
}

function load(path, error, details) {
  try {
    return JSON.parse(readFileSync(join(process.env.FIXTURES, path),'utf8'))
  } catch (e) {
    if (e.code === 'ENOENT') fail(error,details)
    throw e
  }
}

// Locate the list length, then divide out the radices in reverse order.
function orderedWords(symbols, catalog) {
  const n = catalog.length
  let rank = 0n
  for (const digit of symbols.slice(2)) rank = rank * 255n + BigInt(digit)

  let count = 0
  let size = 1n
  let upper = 1n
  while (rank >= upper) {
    if (count === n || count === 80) fail('invalid_fingerprint')
    size *= BigInt(n - count)
    upper += size
    count++
  }
  if (!count) fail('invalid_fingerprint')
  // Each added row supplies seven digits. The edition consumes the first two.
  let cells = 21
  let capacity = 255n ** 19n
  while (upper > capacity) {
    cells += 7
    capacity *= 255n ** 7n
  }
  if (cells !== symbols.length) fail('invalid_fingerprint')
  let index = rank - (upper - size)
  const indices = []
  for (let i = n - count + 1; i <= n; i++) {
    indices.unshift(Number(index % BigInt(i)))
    index /= BigInt(i)
  }
  const pool = catalog.slice()
  return indices.map(i => pool.splice(i,1)[0])
}

function decode(puzzleDate, fingerprint, claims) {
  const text = fingerprint.replace(/[ \t\r\n]/g,'')
  if (text.length < 21 || text.length % 7 || /[^\u2801-\u28ff]/u.test(text)) fail('invalid_fingerprint')
  const symbols = Array.from(text,c => c.charCodeAt(0)-0x2801)
  const edition = 255*symbols[0]+symbols[1]
  const { codec, days } = load(edition+'.json','edition_unavailable',{edition})
  if (codec !== 'ordered-v1') fail('unsupported_codec',{edition})
  if (!Object.hasOwn(days,puzzleDate)) fail('puzzle_unavailable',{puzzleDate,edition})
  const { letters, center, file } = days[puzzleDate]
  const catalog = load(file,'edition_unavailable',{edition}).sort()
  const words = orderedWords(symbols,catalog)
  let score = 0
  const answers = words.map(word => {
    if (score >= 80) fail('invalid_round')
    const isogram = word.length === 7 && new Set(word).size === 7
    const points = word.length === 4 ? 1 : isogram ? 10 : word.length
    score += points
    return {word,points,isogram}
  })
  if (score < 80) fail('invalid_round')
  const result = {puzzleDate,edition,letters,center,score,wordCount:answers.length,
    isogramCount:answers.filter(a => a.isogram).length,answers}
  const warnings = []
  for (const [field,displayed] of Object.entries(claims)) {
    if (displayed !== result[field]) warnings.push({field,displayed,calculated:result[field]})
  }
  return {...result,warnings}
}

try {
  console.log(JSON.stringify(decode(...inputs(process.argv.slice(2))),null,2))
} catch (e) {
  console.log(JSON.stringify(e.error ? e : {error:'fixture_error'},null,2))
  process.exitCode = 1
}
