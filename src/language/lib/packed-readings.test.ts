import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { prepareReadings, readingIndex } from './packed-readings'

const shipped = readFile('public/dicts/ja/readings.dat').then((bytes) =>
  prepareReadings(JSON.parse(gunzipSync(bytes).toString('utf8')), false),
)
it('正式读音包中每个词形都能还原有序的汉字区间，跳过送假名', async () => {
  const packed = await shipped
  const index = readingIndex(packed)
  const forms = packed.forms.trimEnd().split('\n')
  expect(forms.length).toBeGreaterThan(90000)
  const problems = forms.filter((form) => {
    const parts = index.get(form)
    return (
      parts?.map((p) => form.slice(p.start, p.end)).join('') !== form.replace(/[^\p{Script=Han}々]/gu, '')
    )
  })
  expect(problems.slice(0, 10)).toEqual([])
})

it('保留原书词典的逐字、熟字训和活用边界', async () => {
  const index = readingIndex(await shipped)
  const render = (form: string) =>
    index
      .get(form)
      ?.map((p) => `${form.slice(p.start, p.end)}[${p.kana}]`)
      .join('')
  expect(render('食べ物')).toBe('食[た]物[もの]')
  expect(render('見上げた')).toBe('見[み]上[あ]')
  expect(render('学校')).toBe('学[がっ]校[こう]')
  expect(render('大人')).toBe('大人[おとな]')
  expect(render('食べました')).toBe('食[た]')
  expect(render('読んだ')).toBe('読[よ]')
  for (const [form, note] of Object.entries({
    来る: 'く',
    来れば: 'く',
    来た: 'き',
    来ました: 'き',
    来ない: 'こ',
    来い: 'こ',
    来よう: 'こ',
    来られる: 'こ',
  })) {
    expect(render(form)).toBe(`来[${note}]`)
  }
})

it('拒绝损坏的列和指向假名的注音区间', async () => {
  const rows = { forms: '食べた\n', readings: '1,1,た\n', count: 1 }
  await expect(prepareReadings({ ...rows, count: 2 }, false)).rejects.toThrow()
  const index = readingIndex(await prepareReadings(rows, true))
  expect(index.get('食べた')).toBeUndefined()
})
