const han = /[\p{Script=Han}々]/u
const kana = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u
const hira = text => text.replace(/[ァ-ヶ]/gu, c => String.fromCharCode(c.charCodeAt(0) - 96))

// Verify the whole pronunciation. Other senses of the same spelling may have
// different ruby boundaries or a completely different pronunciation.
function fromRuby(word, sound, ruby) {
  let offset = 0
  let reading = ''
  const parts = []
  for (const [base, note] of ruby) {
    const start = word.indexOf(base, offset)
    if (start < 0 || !/^[\p{Script=Han}々]+$/u.test(base) || !kana.test(note)) return
    reading += word.slice(offset, start) + note
    parts.push([start, base.length, note])
    offset = start + base.length
  }
  if (hira(reading + word.slice(offset)) === hira(sound)) return parts
}

// A kana run is a literal anchor. Stop at the second valid partition instead
// of guessing where repeated kana belong (e.g. 出し渋る).
function partition(word, sound) {
  const groups = [...word.matchAll(/[\p{Script=Han}々]+|[^\p{Script=Han}々]+/gu)]
  const results = []
  function visit(i, at, parts) {
    if (results.length > 1) return
    if (i === groups.length) {
      if (at === sound.length) results.push(parts)
      return
    }
    const group = groups[i]
    const size = group[0].length
    if (!han.test(group[0])) {
      if (hira(sound.slice(at, at + size)) === hira(group[0])) visit(i + 1, at + size, parts)
      return
    }
    for (let end = at + 1; end <= sound.length; end++) {
      visit(i + 1, end, [...parts, [group.index, size, sound.slice(at, end)]])
    }
  }
  visit(0, 0, [])
  if (results.length === 1) return results[0]
}

export function alignReading(word, sound, rubies = []) {
  if (!han.test(word) || !kana.test(sound)) return
  for (const ruby of rubies) {
    const parts = fromRuby(word, sound, ruby)
    if (parts?.length) return parts
  }
  return partition(word, sound)
}

function inflected(form, lemma, parts) {
  if (form === lemma) return parts
  // Only the trailing kana may change. Offsets are UTF-16, like DOM Range.
  const stem = text => text.replace(/[\p{Script=Hiragana}]+$/u, '')
  if (stem(form) !== stem(lemma)) return
  if (!lemma.endsWith('来る') || parts.at(-1)[2] !== 'く') return parts
  const tail = form.slice(lemma.length - 1)
  const note = /^(な|られ|よう|い$)/u.test(tail) ? 'こ' : /^れ/u.test(tail) ? 'く' : /^(た|て|ま)/u.test(tail) ? 'き' : ''
  if (note) return [...parts.slice(0, -1), [lemma.length - 2, 1, note]]
}

export function readingColumns(sorted, rows, aliases, rubies) {
  const plans = new Map()
  const forms = []
  const readings = []
  // The lookup shards omit the imperative and volitional. Keep their
  // additional reading plans local to this index.
  const extra = new Map()
  if (rows.has('来る')) {
    for (const form of ['来い', '来よう']) {
      if (!rows.has(form) && !aliases.has(form)) extra.set(form, '来る')
    }
  }
  for (const form of [...sorted, ...extra.keys()].sort()) {
    const lemma = aliases.get(form) ?? extra.get(form) ?? form
    if (!han.test(form)) continue
    if (!plans.has(lemma)) {
      const sound = lemma === '出来る' ? 'できる' : rows.get(lemma)[0]
      plans.set(lemma, alignReading(lemma, sound, rubies.get(lemma)))
    }
    const base = plans.get(lemma)
    const parts = base && inflected(form, lemma, base)
    if (!parts?.length) continue
    forms.push(form)
    readings.push(parts.map(([start, length, note]) => [start, length, note].join(',')).join(' '))
  }
  return { forms: forms.join('\n') + '\n', readings: readings.join('\n') + '\n', count: forms.length }
}
