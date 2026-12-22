import { useEffect, useRef, useState } from 'react'

import { languageProfile } from '../../language/profile'

interface ReaderSpeech {
  postMessage: (message: string) => void
  onmessage: ((event: MessageEvent<unknown>) => void) | null
}

declare global {
  interface Window {
    readerSpeech?: ReaderSpeech
  }
}

export function useSpeech(text: string, language: string) {
  const [failed, setFailed] = useState(false)
  const speak = useRef<(() => void) | null>(null)
  const available =
    !!window.readerSpeech ||
    (!!window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function')

  useEffect(() => {
    setFailed(false)
    if (!available || !text.trim()) return
    const bridge = window.readerSpeech
    const synthesis = window.speechSynthesis
    const lang = languageProfile(language).speechLocale
    let stop: (() => void) | undefined

    speak.current = () => {
      setFailed(false)
      try {
        stop?.()
        if (bridge) {
          bridge.onmessage = (event) => {
            if (event.data === 'failed') setFailed(true)
          }
          stop = () => {
            bridge.onmessage = null
            bridge.postMessage('stop')
          }
          bridge.postMessage(JSON.stringify({ text, lang }))
          return
        }
        const utterance = new SpeechSynthesisUtterance(text)
        utterance.lang = lang
        utterance.onerror = (event) => {
          if (event.error !== 'interrupted' && event.error !== 'canceled') setFailed(true)
        }
        stop = () => {
          utterance.onerror = null
          synthesis.cancel()
        }
        if (synthesis.paused) synthesis.resume?.()
        synthesis.speak(utterance)
      } catch {
        setFailed(true)
      }
    }
    return () => {
      speak.current = null
      stop?.()
    }
  }, [available, text, language])

  return { speak: () => speak.current?.(), failed, available }
}
