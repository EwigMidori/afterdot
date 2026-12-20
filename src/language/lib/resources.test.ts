import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { QueryClient } from '@tanstack/react-query'
import { expect, it } from 'vitest'
import { japaneseSpan } from './phrasing'
import { type AssetReader, dictionaryQuery, languageLevels } from './resources'

const assets: AssetReader = async (lang, part) =>
  JSON.parse(gunzipSync(await readFile(`public/dicts/${lang}/${part}.dat`)).toString('utf8'))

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
