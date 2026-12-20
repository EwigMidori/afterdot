import { useEffect, useState } from 'react'
import { z } from 'zod'
import { themes } from '../appearance/themes'
import { explanationLanguage, t } from '../language/pairs'
import { type Preferences, settings } from '../library/data'

export function usePreferences(storage: Storage, doc: Document) {
  const [prefs, setPrefs] = useState(() => {
    const saved = storage.getItem('prefs')
    if (saved === null) return null
    try {
      return settings.parse(JSON.parse(saved))
    } catch {
      return null
    }
  })
  const [scheme] = useState(() => doc.defaultView?.matchMedia?.('(prefers-color-scheme: dark)'))
  const [dark, setDark] = useState(Boolean(scheme?.matches))
  const firstRun = prefs === null
  useEffect(() => {
    if (!firstRun || !scheme) return
    const sync = () => setDark(scheme.matches)
    scheme.addEventListener('change', sync)
    return () => scheme.removeEventListener('change', sync)
  }, [scheme, firstRun])
  const theme = prefs?.theme ?? (dark ? 'dark' : 'light')
  useEffect(() => {
    doc.documentElement.lang = explanationLanguage()
    doc.title = t('Afterdot · 句末', 'Afterdot')
    doc.documentElement.dataset.theme = theme
    doc.querySelector('meta[name=theme-color]')?.setAttribute('content', themes[theme].background)
  }, [doc, theme])
  const change = (patch: Partial<Preferences>) => {
    const next = settings.parse({ theme, ...prefs, ...patch })
    if (next.profile !== prefs?.profile) storage.removeItem('last')
    storage.setItem('prefs', JSON.stringify(next))
    if (next.explanationLanguage !== explanationLanguage()) {
      doc.defaultView?.location.reload()
      return
    }
    setPrefs(next)
  }
  return { prefs, change, theme }
}

export function useBookNavigation(host: Window) {
  const storage = host.localStorage
  const [opened, setOpened] = useState(() => z.string().catch('').parse(storage.getItem('last')))
  const open = (book: { id: string }) => {
    storage.setItem('last', book.id)
    setOpened(book.id)
  }
  const leave = () => {
    storage.removeItem('last')
    setOpened('')
  }
  return { opened, open, leave }
}
