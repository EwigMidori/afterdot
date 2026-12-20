import { describe, expect, it } from 'vitest'
import { mergeFamiliar, readFamiliarFile } from './familiar'

const levels = new Map([
  ['running', { lemma: 'run', level: 1 }],
  ['ran', { lemma: 'run', level: 1 }],
  ['読んだ', { lemma: '読む', level: 1 }],
])

describe('导入熟词', () => {
  it('按语言还原词形，保留熟词独立短语，重复导入不新增条目', async () => {
    const input = 'Running\n ran, run\nrun counter to\n\t   Run   counter    to\n読んだ\n\n'
    const result = await mergeFamiliar(input, 'en', levels, ['book'])
    expect(result).toEqual({ entries: ['book', 'run', 'run counter to'], added: 2, skipped: 1 })
    expect(await mergeFamiliar(input, 'en', levels, result.entries)).toMatchObject({
      added: 0,
      entries: result.entries,
    })
    expect(await mergeFamiliar('読む、 読んだ ; Running', 'ja', levels, [])).toEqual({
      entries: ['読む'],
      added: 1,
      skipped: 1,
    })
  })
  it('拦截空白、无效、过长、溢出的输入，保留现有熟词', async () => {
    const existing = ['book']
    for (const text of [' ', '<script>', 'a'.repeat(73), '\u0000', '\n', '走る']) {
      await expect(mergeFamiliar(text, 'en', levels, existing)).rejects.toThrow('未找到')
    }
    expect(existing).toEqual(['book'])
    const full = Array.from({ length: 30000 }, (_, i) => String(i))
    await expect(mergeFamiliar('moon', 'en', levels, full)).rejects.toThrow('30,000')
    expect(full).toHaveLength(30000)
  })
  it('校验 UTF-8 文件和大小', async () => {
    expect(await readFamiliarFile(new File(['\uFEFF読む'], 'terms.txt'))).toBe('読む')
    await expect(readFamiliarFile(new File([new Uint8Array([255, 255])], 'terms.txt'))).rejects.toThrow(
      'UTF-8',
    )
    await expect(readFamiliarFile(new File([new Uint8Array(2097153)], 'terms.txt'))).rejects.toThrow('2 MB')
  })
})
