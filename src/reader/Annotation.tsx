import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Share2, Volume2, X } from 'lucide-react'
import { m, useIsPresent, useReducedMotion } from 'motion/react'
import { useRef } from 'react'
import { useSheetDrag } from '../components/ui/useSheetDrag'
import { readingCopy, useLookupExtension } from '../extensions/host'
import { dictionaryQuery } from '../language/lib/resources'
import { t } from '../language/pairs'
import type { Preferences } from '../library/data'
import type { Lookup } from '../selection'
import { Bilingual } from './components/Bilingual'
import { SentenceCapture } from './components/Capture'
import { Definition } from './components/Definition'
import { Grammar } from './components/Grammar'
import { useSpeech } from './hooks/useSpeech'
import { findDefinition } from './lib/lookup'

interface Props {
  lookup: Lookup
  dock: 'top' | 'bottom'
  bookTitle: string
  close: () => void
  prefs: Preferences
  openPanel?: (panel: string) => void
  resume?: () => void
  chapter?: Document
  onShareQuote?: (card: { quote: string; translation?: string }) => void
}
export function Annotation({
  lookup,
  bookTitle,
  close,
  prefs,
  dock,
  openPanel,
  resume,
  chapter,
  onShareQuote,
}: Props) {
  const visible = useIsPresent()
  const quiet = useReducedMotion()
  const wide = window.matchMedia('(min-width:1000px)').matches
  const sheetRef = useRef<HTMLElement>(null)
  const headerRef = useSheetDrag(sheetRef, close, {
    direction: dock === 'top' ? 'up' : 'down',
    mediaQuery: '(max-width: 999px)',
    allowContentEdge: true,
  })
  const offset = wide || quiet ? 0 : dock === 'bottom' ? '105%' : '-105%'
  const edge = { opacity: 0, y: offset, x: wide && !quiet ? 6 : 0 }
  const client = useQueryClient()
  const { speak, failed, available } = useSpeech(lookup.text, prefs.profile)
  const line = lookup.kind === 'sentence'
  const sample = findDefinition(lookup)
  const localMeaning = sample.entry ? sample.meaning : ''
  const local = useQuery({ ...dictionaryQuery(client, prefs.profile, lookup.text), enabled: !line })
  const extra = useLookupExtension({
    prefs,
    lookup,
    visible,
    line,
    hasLocalEntry: Boolean(sample.entry),
    hasLocalMeaning: Boolean(localMeaning),
    localData: local.data,
    localError: local.error,
    localFetching: local.isFetching,
    sampleSource: sample.entry?.en,
    openPanel,
    resume,
    chapter,
  })
  const sentence = sample.entry?.en ?? lookup.sentence
  const translation = extra.translation || sample.entry?.zh || ''
  const pairs = extra.pairs ?? sample.pairs
  const expression = {
    term: lookup.text,
    bookTitle,
    sentence,
    translation,
    lemma: extra.lemma || sample.lemma || local.data?.lemma || lookup.text,
    reading: extra.reading || sample.reading || local.data?.pronunciation,
    meaning: extra.meaning || localMeaning || local.data?.senses[0] || '',
  }
  return (
    <m.aside
      ref={sheetRef}
      className="annotation"
      data-kind={lookup.kind}
      data-dock={dock}
      aria-label={t('查询结果', 'Lookup results')}
      inert={!visible}
      aria-hidden={!visible}
      initial={edge}
      animate={{ opacity: 1, x: 0, y: 0 }}
      exit={{ ...edge, transition: { duration: quiet ? 0 : 0.145, ease: 'easeIn' } }}
      transition={{ duration: quiet ? 0 : 0.225, ease: [0.2, 0.84, 0.22, 1] }}
    >
      <header ref={headerRef}>
        <span>{line ? readingCopy.sentenceLookupLabel(Boolean(translation)) : t('释义', 'Definition')}</span>
        {line && extra.headerAction}
        {line && onShareQuote && (
          <button
            type="button"
            className="icon"
            aria-label={t('分享卡片', 'Share card')}
            title={t('分享卡片', 'Share card')}
            onClick={() => onShareQuote({ quote: sentence, translation: translation || undefined })}
          >
            <Share2 />
          </button>
        )}
        {available && (
          <button type="button" className="icon" aria-label={t('朗读', 'Read aloud')} onClick={speak}>
            <Volume2 />
          </button>
        )}
        <button type="button" className="icon" aria-label={t('关闭查询', 'Close lookup')} onClick={close}>
          <X />
        </button>
      </header>
      {failed && (
        <small role="alert">{t('当前设备缺少可用的语音。', 'No voice is available on this device.')}</small>
      )}
      {line ? (
        <>
          <Bilingual
            language={prefs.profile}
            source={sentence}
            translation={translation}
            pairs={pairs}
            bookTitle={bookTitle}
          />
          {extra.sentenceStatus}
          {!extra.hideCapture && (
            <SentenceCapture sentence={sentence} bookTitle={bookTitle} translation={translation} />
          )}
          {extra.grammar ?? (sample.entry && <Grammar source={sample.entry.en} language={prefs.profile} />)}
        </>
      ) : (
        <Definition
          language={prefs.profile}
          expression={expression}
          reference={extra.reference}
          dictionary={local.data}
          loading={local.isFetching || extra.loading}
          follow={extra.follow}
        />
      )}
      {extra.wordStatus}
      {!line && local.error && (
        <div role="alert" className="lookup-status">
          {t('词典未能打开', 'Couldn’t open the dictionary.')}
          <button type="button" className="ml-2 text-primary" onClick={() => void local.refetch()}>
            {t('重试', 'Retry')}
          </button>
        </div>
      )}
    </m.aside>
  )
}
