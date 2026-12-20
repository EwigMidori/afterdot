import { createReadStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { createGunzip, gunzipSync, gzipSync } from 'node:zlib'
import { z } from 'zod'

const strings = z.array(z.string()).default([])
const entry = z.object({
  word: z.string(),
  lang_code: z.literal('ja'),
  pos: z.string(),
  redirects: strings,
  senses: z.array(z.object({ glosses: strings, tags: strings })).default([]),
  forms: z.array(z.object({
    form: z.string(),
    tags: strings,
    ruby: z.array(z.tuple([z.string(), z.string()])).default([]),
  })).default([]),
})
const kana = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u
const excluded = new Set(['name', 'character', 'romanization', 'symbol', 'syllable', 'affix'])
const skipped = new Set(['obsolete', 'archaic', 'no-gloss', 'form-of', 'alt-of'])

// Some canonical forms contain punctuation, commentary or no machine-readable ruby.
const fallbackReadings = new Map(Object.entries({
  お元気ですか: 'おげんきですか', 主体思想: 'しゅたいしそう', 乾: 'けん',
  五右衛門風呂: 'ごえもんぶろ', 何歳ですか: 'なんさいですか', 加速度計: 'かそくどけい',
  大怪獣: 'だいかいじゅう', 女の方: 'おんなのかた', 好ハオ: 'ハオ',
  島根: 'しまね', 棍: 'こん', 父母: 'ふぼ', 球体: 'きゅうたい', 男の方: 'おとこのかた',
  神を信じますか: 'かみをしんじますか', 穣: 'じょう', 絵に描いた餅: 'えにかいたもち',
  酌量: 'しゃくりょう', 隣の芝生は青く見える: 'となりのしばふはあおくみえる',
  雑巾掛けする: 'ぞうきんがけする', 雲紋雀蛾: 'ウンモンスズメ', 青二才: 'あおにさい',
  類聚する: 'るいじゅする',
}))

function definitions(row) {
  return row.senses.filter(sense => !sense.tags.some(tag => skipped.has(tag)))
    .map(sense => sense.glosses.at(-1)?.trim())
    .filter(text => text && /[a-z]/iu.test(text) && text.length <= 160 && !text.includes('\n'))
}

function pronunciation(row, word) {
  if (kana.test(word)) return word
  const form = row.forms.find(f => f.form === word && f.tags.includes('canonical'))
  let reading = word
  for (const [base, ruby] of form?.ruby ?? []) reading = reading.replace(base, ruby)
  return kana.test(reading) ? reading : fallbackReadings.get(word)
}

async function extract(path) {
  const rows = new Map()
  const redirects = new Map()
  const input = createReadStream(path)
  const unzip = createGunzip()
  input.on('error', error => unzip.destroy(error))
  const lines = createInterface({ input: input.pipe(unzip), crlfDelay: Infinity })
  for await (const line of lines) {
    if (!line.trim()) continue
    const row = entry.parse(JSON.parse(line))
    const word = row.word.normalize('NFKC')
    if (!/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}々ー]{1,24}$/u.test(word)) continue
    if (row.pos === 'soft-redirect') {
      redirects.set(word, row.redirects)
      continue
    }
    if (excluded.has(row.pos)) continue
    const senses = definitions(row)
    if (!senses.length) continue
    // Wiktionary puts the verb 勉強する on the page for the noun 勉強.
    const verb = word + 'する'
    if (row.pos === 'verb' && row.forms.some(f => f.form === verb && f.tags.includes('canonical'))) {
      rows.set(verb, ['', pronunciation(row, verb), senses.slice(0, 6), 6])
      continue
    }
    const previous = rows.get(word)
    const reading = pronunciation(row, word)
    if (previous?.[1] && reading && reading !== previous[1]) continue
    const meanings = [...new Set([...(previous?.[2] ?? []), ...senses])].slice(0, 6)
    rows.set(word, ['', previous?.[1] || reading, meanings, 6])
  }
  // Some common spellings list a counter or a rare reading before the usual noun.
  for (const [word, reading, ...senses] of [
    ['本', 'ほん', 'a book', 'a volume', 'counter for long, thin objects'],
    ['今日', 'きょう', 'today'],
    ['日', 'ひ', 'day', 'sun'],
    ['年', 'とし', 'year', 'age'],
    ['魚', 'さかな', 'fish'],
    ['車', 'くるま', 'car', 'vehicle', 'wheel'],
    ['彼', 'かれ', 'he', 'boyfriend'],
    ['日本', 'にほん', 'Japan'],
    ['先生', 'せんせい', 'teacher', 'a title for teachers, doctors and other professionals'],
    ['中', 'なか', 'inside', 'middle', 'among'],
    ['間', 'あいだ', 'space between', 'interval', 'while'],
  ]) rows.set(word, ['', reading, senses, 6])
  for (const [word, targets] of redirects) {
    if (rows.has(word) || !kana.test(word)) continue
    const target = targets.find(term => rows.get(term)?.[1] === word)
    if (target) rows.set(word, [target, word, rows.get(target)[2], 6])
  }
  for (const [word, row] of rows) if (!row[1]) rows.delete(word)
  return rows
}

// Keep the same lemma and JLPT level as the tokenizer, including inflected forms.
function addJapaneseForms(rows) {
  const { forms, roots, tiers } = JSON.parse(gunzipSync(readFileSync('public/dicts/ja/levels.dat')))
  const terms = forms.split('\n')
  const lemmas = roots.split('\n')
  for (let i = 0; i < tiers.length; i++) {
    const term = terms[i]
    const lemma = lemmas[i]
    const row = rows.get(lemma || term)
    if (row) rows.set(term, [lemma || row[0], row[1], row[2], Number(tiers[i])])
  }
}

function publish(rows) {
  const folder = 'public/dicts/ja-en'
  mkdirSync(folder, { recursive: true })
  const save = (key, body) => writeFileSync(`${folder}/${key}.dat`, gzipSync(JSON.stringify(body), { level: 9 }))
  const terms = [...rows.keys()].sort()
  const bounds = []
  for (let i = 0; i < 64; i++) {
    const part = terms.slice(Math.floor(i * terms.length / 64), Math.floor((i + 1) * terms.length / 64))
    if (!part.length) throw new Error('Missing Japanese entries')
    save(i, Object.fromEntries(part.map(term => [term, rows.get(term)])))
    bounds.push(part.at(-1))
  }
  save('bounds', bounds)
}

const rows = await extract(process.argv[2] ?? 'artifacts/.work/data/ja-en.jsonl.gz')
const entries = rows.size
addJapaneseForms(rows)
publish(rows)
console.info('ja-en', { entries, search: rows.size })
