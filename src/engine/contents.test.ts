import { expect, test } from 'vitest'
import { readableContents } from './contents'

test('保留无链接父卷，去重可读目标，剔除空分组和失效链接', () => {
  const first = { label: 'I', href: 'a' }
  const second = { label: 'II', href: 'b' }
  const missing = { label: 'Missing', href: 'lost' }
  const entries = [
    { label: 'Volume', href: '', subitems: [first, missing, first] },
    { label: 'Part', href: 'lost', subitems: [second] },
    { label: 'Empty', href: '', subitems: [missing] },
  ]
  expect(readableContents(entries, (href) => href !== 'lost')).toEqual([
    { label: 'Volume', href: '', subitems: [first] },
    { label: 'Part', href: '', subitems: [second] },
  ])
})
