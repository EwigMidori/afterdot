import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { QueryClient } from '@tanstack/react-query'
import { expect, it } from 'vitest'
import { japaneseSpan } from './phrasing'
import { type AssetReader, dictionaryQuery, type LevelIndex, languageLevels } from './resources'

const assets: AssetReader = async (lang, part) =>
  JSON.parse(gunzipSync(await readFile(`public/dicts/${lang}/${part}.dat`)).toString('utf8'))

type Row = [string, string, string[], number]

function fakeAssets(entries: Record<string, Row>): AssetReader {
  const bounds = Array.from({ length: 64 }, () => '\uffff')
  return async (_lang, part) => {
    if (part === 'bounds') return bounds
    if (part === '0') return entries
    return {}
  }
}

it('日英与日汉分片独立缓存，日语活用词复用读音、词元和分级', async () => {
  const client = new QueryClient()
  try {
    for (const [term, gloss] of [
      ['猫', 'cat'],
      ['本', 'book'],
      ['今日', 'today'],
      ['走った', 'run'],
      ['読んだ', 'read'],
      ['食べました', 'eat'],
      ['青かった', 'blue'],
      ['見た', 'see'],
    ]) {
      const chinese = dictionaryQuery(client, 'ja', term, assets, 'zh-Hans')
      const en = await client.fetchQuery(dictionaryQuery(client, 'ja', term, assets, 'en'))
      const zh = await client.fetchQuery(chinese)
      expect(en?.senses[0], term).toContain(gloss)
      expect(zh?.senses).not.toEqual(en?.senses)
      expect(zh).toMatchObject({ lemma: en?.lemma, pronunciation: en?.pronunciation, level: en?.level })
      expect(await client.fetchQuery(chinese)).toBe(zh)
    }
    const study = await client.fetchQuery(dictionaryQuery(client, 'ja', '勉強する', assets, 'en'))
    expect(study?.pronunciation).toBe('べんきょうする')
    expect(study?.senses[0]).toContain('study')
    expect(await client.fetchQuery(dictionaryQuery(client, 'en', 'cat', assets, 'en'))).toBeNull()
  } finally {
    client.clear()
  }
})
it('从实际语言包中还原英语不规则词形，保留短语与专业名词', async () => {
  const client = new QueryClient()
  const get = (text: string) => client.fetchQuery(dictionaryQuery(client, 'en', text, assets))
  expect((await get('BOUGHT'))?.lemma).toBe('buy')
  expect((await get('Gave'))?.senses.join('')).toContain('给')
  expect((await get('give up'))?.senses[0]).toContain('放弃')
  expect((await get('Olivine'))?.senses[0]).toContain('橄榄石')
  expect(await get('quorvilium')).toBeNull()
  expect(await get('constructorzzzzz')).toBeNull()
  client.clear()
})
it('活用词的每个字都命中同一表达，常用日语附读音', async () => {
  const client = new QueryClient()
  const index = await client.fetchQuery(languageLevels('ja', assets))
  for (const [term, lemma, pronunciation] of [
    ['読んだ', '読む', 'よむ'],
    ['走った', '走る', 'はしる'],
    ['食べました', '食べる', 'たべる'],
    ['見た', '見る', 'みる'],
    ['青かった', '青い', 'あおい'],
  ]) {
    const result = await client.fetchQuery(dictionaryQuery(client, 'ja', term, assets))
    expect(result).toMatchObject({ lemma, pronunciation })
    const line = `昨日は${term}。`
    for (let i = 3; i < 3 + term.length; i++) {
      const found = japaneseSpan(line, i, { start: i, end: i + 1 }, index)
      expect(line.slice(found.start, found.end)).toBe(term)
    }
  }
  const cat = await client.fetchQuery(dictionaryQuery(client, 'ja', '猫', assets))
  expect(cat?.pronunciation).toBe('ねこ')
  client.clear()
})

it('英语变形短语与可拆分短语回退到规范原型并保持非短语未命中', async () => {
  const entries: Record<string, Row> = {
    looking: ['look', '', ['看'], 1],
    'look forward to': ['', '', ['期待，盼望'], 3],
    made: ['make', '', ['做'], 1],
    "make up one's mind": ['', '', ['下决心'], 3],
    changed: ['change', '', ['改变'], 1],
    "change one's mind": ['', '', ['改变主意'], 3],
    look: ['look', '', ['看'], 1],
    'look up': ['', '', ['查阅'], 1],
    turned: ['turn', '', ['转'], 1],
    'turn off': ['', '', ['关掉'], 1],
    came: ['come', '', ['来'], 1],
    'come across': ['', '', ['偶遇'], 2],
  }
  const client = new QueryClient()
  const get = (text: string) => client.fetchQuery(dictionaryQuery(client, 'en', text, fakeAssets(entries)))
  expect(await get('looking forward to')).toMatchObject({ lemma: 'look forward to', senses: ['期待，盼望'] })
  expect(await get('made up her mind')).toMatchObject({ lemma: "make up one's mind", senses: ['下决心'] })
  expect(await get('changed their minds')).toMatchObject({ lemma: "change one's mind", senses: ['改变主意'] })
  expect(await get('look it up')).toMatchObject({ lemma: 'look up', senses: ['查阅'] })
  expect(await get('turned the light off')).toMatchObject({ lemma: 'turn off', senses: ['关掉'] })
  expect(await get('came across')).toMatchObject({ lemma: 'come across', senses: ['偶遇'] })
  expect(await get('unknown phrase')).toBeNull()
  client.clear()
})

it('日语活用短语回退到词典中的原型短语', async () => {
  const entries: Record<string, Row> = {
    気がつく: ['', 'きがつく', ['注意到；察觉'], 1],
    間に合う: ['', 'まにあう', ['来得及'], 2],
    にもかかわらず: ['', '', ['尽管，虽然'], 3],
  }
  const client = new QueryClient()
  const get = (text: string) => client.fetchQuery(dictionaryQuery(client, 'ja', text, fakeAssets(entries)))
  expect(await get('気がつかなかった')).toMatchObject({ lemma: '気がつく', senses: ['注意到；察觉'] })
  expect(await get('間に合いませんでした')).toMatchObject({ lemma: '間に合う', senses: ['来得及'] })
  expect(await get('にもかかわらず')).toMatchObject({ lemma: 'にもかかわらず', senses: ['尽管，虽然'] })
  expect(await get('存在しない言葉')).toBeNull()
  client.clear()
})

it('日语词形扩展在词典只收录短语原型时也覆盖完整活用', () => {
  const index: LevelIndex = {
    get: (term) => (term === '気がつく' ? { lemma: '気がつく', level: 1 } : undefined),
    maxLength: () => 4,
  }
  const line = '彼は気がつかなかった。'
  const found = japaneseSpan(line, 2, { start: 2, end: 3 }, index)
  expect(line.slice(found.start, found.end)).toBe('気がつかなかった')
})

it('真实离线词典支持变形短语回退', async () => {
  const client = new QueryClient()
  try {
    const en = (text: string) => client.fetchQuery(dictionaryQuery(client, 'en', text, assets))
    expect(await en('made up her mind')).toMatchObject({ lemma: "make up one's mind" })
    expect(await en('came across')).toMatchObject({ lemma: 'come across' })
    expect(await en('look it up')).toMatchObject({ lemma: 'look up' })
    expect(await en('turned the light off')).toMatchObject({ lemma: 'turn off' })
    expect((await en('looking forward to'))?.senses[0]).toContain('期待')
    const ja = (text: string) => client.fetchQuery(dictionaryQuery(client, 'ja', text, assets))
    expect(await ja('間に合いませんでした')).toMatchObject({ lemma: '間に合う' })
    expect((await ja('にもかかわらず'))?.senses[0]).toContain('尽管')
    expect(await ja('わけにはいかなかった')).toMatchObject({ lemma: 'わけにはいかない' })
  } finally {
    client.clear()
  }
})
