import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { levelIndex, packedLevels, prepareLevels } from './packed-levels'

const raw = { forms: 'ant\napples\ncome about\n猫\n', roots: '\napple\n\n\n', tiers: '1234' }

it('用词首分区定位首尾词形、原形和短语，不误匹配前缀或相邻词', async () => {
  const packed = await prepareLevels(raw, true)
  const roundTrip = structuredClone(packed, {
    transfer: [packed.positions.buffer, packed.first.buffer, packed.longest.buffer],
  })
  const index = levelIndex(packedLevels.parse(roundTrip))
  expect(index.get('ant')).toEqual({ lemma: 'ant', level: 1 })
  expect(index.get('apples')).toEqual({ lemma: 'apple', level: 2 })
  expect(index.get('猫')).toEqual({ lemma: '猫', level: 4 })
  expect(index.beginsPhrase?.('come')).toBe(true)
  expect(index.maxLength?.('a'.charCodeAt(0))).toBe(6)
  for (const query of ['', 'a', 'abacus', 'ao', 'applesauce', 'boo', 'cell', '鼠', '龥'])
    expect(index.get(query)).toBeUndefined()
})

it('拒绝长度不匹配、无效难度和错误排序的词表', async () => {
  for (const problem of [
    { tiers: '1014' },
    { tiers: '12345' },
    { tiers: '123' },
    { forms: 'apple\napple\nleg\nzz\n' },
    { forms: 'b\na\nc\nd\n' },
    { forms: '\na\nc\nd\n' },
    { roots: '\n\n\n' },
    { roots: '\n\n\n\n\n' },
  ])
    await expect(prepareLevels({ ...raw, ...problem }, false)).rejects.toThrow()
})

it.each(['en', 'ja'])('%s 语言包全部索引项均能还原难度和词元', async (language) => {
  const bytes = await readFile(`public/dicts/${language}/levels.dat`)
  const packed = await prepareLevels(JSON.parse(gunzipSync(bytes).toString('utf8')), false)
  const index = levelIndex(packed)
  const forms = packed.forms.split('\n')
  const roots = packed.roots.split('\n')
  let matched = 0
  for (let i = 0; i < packed.tiers.length; i++) {
    const item = index.get(forms[i])
    if (item?.level === Number(packed.tiers[i]) && item.lemma === (roots[i] || forms[i])) matched++
  }
  expect(matched).toBe(packed.tiers.length)
})
