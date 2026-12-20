import { expect, test } from 'vitest'
import { chapterRows } from './chapterRows'

test('搜索可穿过折叠的多层父卷并区分同名章节，清空后恢复层级', () => {
  const outline = ['甲卷', '乙卷'].map((label) => ({
    label,
    href: '',
    subitems: [{ label: '前篇', href: '', subitems: [{ label: 'Chapter I', href: label }] }],
  }))
  const folded = new Set([outline[0]])
  const search = (q: string) => chapterRows(outline, '合集', folded, q)
  expect(search('chapter').map((row) => row.context)).toEqual(['甲卷 › 前篇', '乙卷 › 前篇'])
  expect(search('甲卷').map((row) => row.href)).toEqual(['甲卷'])
  expect(search('').map((row) => row.depth)).toEqual([0, 0, 1, 2])
  expect(search('')[0].expanded).toBe(false)
  expect(search('')[1].expanded).toBe(true)
})
