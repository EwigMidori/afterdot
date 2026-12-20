// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { GrammarGuide } from './GrammarGuide'

afterEach(cleanup)

it('长句中过深的嵌套仍显示标题，缩进最多两层', () => {
  render(<GrammarGuide language="en" source="might" explanation=">>>结果｜「might」保留可能的语气。" />)
  expect(screen.getByRole('listitem').dataset.depth).toBe('2')
  expect(screen.getByRole('heading').textContent).toBe('结果')
})

it('先显示主句，缩进内层原因和比较，引用的每段文字都能在原文中找到', () => {
  render(
    <GrammarGuide
      language="en"
      source="for as you are as handsome as any of them, Mr. Bingley might like you"
      explanation={
        '主干｜“for”引出理由。\r\n>原因｜「as you are」表示“既然你”。\n>>比较|"as handsome as" 表示同等比较。'
      }
    />,
  )
  const steps = screen.getAllByRole('listitem')
  expect(steps.map((step) => step.dataset.depth)).toEqual(['0', '1', '2'])
  expect(steps.map((step) => within(step).getByRole('heading').textContent)).toEqual(['主干', '原因', '比较'])
  expect(screen.getAllByRole('strong').map((quote) => quote.textContent)).toEqual([
    'for',
    'as you are',
    'as handsome as',
  ])
  expect(steps[1].textContent).toContain('“既然你”')
})

it('日语短句保留原文语言，旧版纯文字解析仍可阅读', () => {
  render(
    <GrammarGuide
      language="ja"
      source="きれいな音だけど、海が違うよ"
      explanation="「海が違うよ」里的よ提醒对方。"
    />,
  )
  expect(screen.getByRole('strong').lang).toBe('ja')
  expect(screen.getByRole('listitem').textContent).toBe('海が違うよ里的よ提醒对方。')
  expect(screen.queryByRole('heading')).toBeNull()
})

it('格式异常或含 HTML 的片段只作为文字显示', () => {
  const source = '<img src=x>'
  render(<GrammarGuide language="en" source={source} explanation={'主干｜\n「<img src=x>」'} />)
  expect(screen.getByText('主干｜')).toBeDefined()
  expect(screen.getByRole('strong').textContent).toBe(source)
  expect(screen.queryByRole('img')).toBeNull()
})
