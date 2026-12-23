import { useQuery } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { Language } from '../../language/courses'
import { explanationLanguage, t } from '../../language/pairs'
import { GrammarGuide } from './GrammarGuide'
import './grammar.css'

interface Props {
  source: string
  language: Language
}
export function Grammar({ source, language }: Props) {
  const [show, toggle] = useState(false)
  const local = useQuery({
    queryKey: ['grammar', 'sample', explanationLanguage(), source],
    queryFn: async () => (await import('../lib/localGrammar')).localGrammar(source),
    staleTime: Infinity,
    networkMode: 'always',
    retry: false,
  })
  if (local.error)
    return (
      <button type="button" className="text-primary" onClick={() => void local.refetch()}>
        {t('重新加载本地语法', 'Reload offline grammar notes')}
      </button>
    )
  if (!local.data) return null
  return (
    <section className="grammar">
      <button type="button" aria-expanded={show} onClick={() => toggle(!show)}>
        {t('语法解析', 'Grammar')}
        <ChevronDown size={16} />
      </button>
      {show && <GrammarAnswer source={source} language={language} explanation={local.data} />}
    </section>
  )
}

// Reveal the first step below the pinned header. If the reader scrolled
// back to the original while waiting, keep their position.
export function revealGrammar(content: HTMLElement | null) {
  const section = content?.parentElement
  const panel = section?.closest('.annotation')
  const header = panel?.querySelector('header')
  if (!section || !panel || !header) return
  const top = section.getBoundingClientRect().top
  const panelBottom = panel.getBoundingClientRect().bottom
  if (top >= panelBottom || section.getBoundingClientRect().bottom <= panelBottom) return
  const distance = top - header.getBoundingClientRect().bottom
  if (distance > 0) panel.scrollTop += distance
}

function GrammarAnswer({ source, language, explanation }: Props & { explanation: string }) {
  const content = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (explanation) revealGrammar(content.current)
  }, [explanation])
  return (
    <div ref={content} aria-live="polite">
      <GrammarGuide source={source} language={language} explanation={explanation} />
    </div>
  )
}
