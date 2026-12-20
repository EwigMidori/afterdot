// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { dictionaryQuery } from '../../language/lib/resources'
import { settings } from '../../library/data'
import { createGlossReader, shortMeaning } from './resolve'

const prefs = settings.parse({ profile: 'en', inlineGloss: true })
const client = new QueryClient()
const key = dictionaryQuery(client, 'en', 'bank').queryKey
const entry = { lemma: 'bank', pronunciation: '', senses: ['银行'], level: 1 }
const target = (sentence: string) => ({
  lookup: { kind: 'word' as const, text: 'bank', sentence },
  write: vi.fn(),
})
beforeEach(() => {
  client.setQueryData(key, entry)
})
afterEach(() => {
  client.clear()
  vi.resetAllMocks()
})

it('省略附加义项和词性，保留简短中文释义', () => {
  expect(shortMeaning('n. 河岸；银行')).toBe('河岸')
  expect(shortMeaning('river bank')).toBe('')
  expect(shortMeaning('春天来临后生长的植物')).toBe('春天来临后生…')
})

it('样章优先采用随书释义', async () => {
  const read = createGlossReader(client)
  const sample = {
    lookup: {
      kind: 'word' as const,
      text: 'universally',
      sentence:
        'It is a truth universally acknowledged, that a single man in possession of a good fortune must be in want of a wife.',
    },
    write: vi.fn(),
  }
  await read([sample], prefs, () => true)
  expect(sample.write).toHaveBeenCalledOnce()
})

it('仅标出单一义项，遇到多义词保留原文', async () => {
  const read = createGlossReader(client)
  const first = target('The bank has no money.')
  const second = target('They stood on the bank.')
  await read([first], prefs, () => true)
  expect(first.write).toHaveBeenCalledWith('银行')
  client.setQueryData(key, { ...entry, senses: ['银行', '河岸'] })
  await read([second], prefs, () => true)
  expect(second.write).not.toHaveBeenCalled()
})

it('翻页后停止旧请求队列与过期渲染', async () => {
  const read = createGlossReader(client)
  const first = target('The bank has no money.')
  let current = true
  const loading = read([first], prefs, () => current)
  current = false
  await loading
  expect(first.write).not.toHaveBeenCalled()
})
