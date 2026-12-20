import { courses, type Language } from '../language/courses'
import { t } from '../language/pairs'
import type { ShelfAccess } from '../library/shelfEdit'
import { consume, listShared, type Result } from './inbox'

export interface Notice {
  message: string
  kind: 'success' | 'duplicate' | 'warning'
  filename?: string
  retry: boolean
}

function summary(groups: Map<Language, Record<Result, number>>, filename?: string): Notice {
  const lines: string[] = []
  let retry = false
  let savedCount = 0
  let invalidCount = 0
  for (const [profile, { saved, duplicate, invalid, retry: failed }] of groups) {
    savedCount += saved
    invalidCount += invalid
    const label = courses[profile].label
    const parts = [t(`${label}书架`, `${label} shelf`)]
    if (saved) parts.push(t(`已导入 ${saved} 本`, `Imported ${saved}`))
    if (duplicate) parts.push(t(`已跳过 ${duplicate} 本重复书籍`, `Duplicates skipped: ${duplicate}`))
    if (invalid) parts.push(t(`${invalid} 个文件损坏或格式有误`, `Damaged or unsupported files: ${invalid}`))
    if (failed) {
      retry = true
      parts.push(t(`${failed} 个文件待重试`, `Files to retry: ${failed}`))
    }
    lines.push(parts.join(' · '))
  }
  const kind = retry || invalidCount ? 'warning' : savedCount ? 'success' : 'duplicate'
  return { message: lines.join('\n'), kind, retry, filename: savedCount === 1 ? filename : undefined }
}

// A profile change remounts the whole workspace. Wait for outstanding IPC
// before saving the next profile or checking for already committed copies.
let previous = Promise.resolve()

export function receive(shelf: ShelfAccess, notify: (notice: Notice) => void) {
  const controller = new AbortController()
  const { signal } = controller
  let active = false
  let requested = false
  const fail = () =>
    notify({
      kind: 'warning',
      message: t(
        '无法接收分享的文件，请检查存储空间。',
        'Could not receive shared files. Check device storage.',
      ),
      retry: true,
    })

  async function drain() {
    const seen = new Set<string>()
    const failed: string[] = []
    let filename: string | undefined
    const groups = new Map<Language, Record<Result, number>>()
    while (requested && !signal.aborted) {
      requested = false
      const files = await listShared(shelf.profile, failed)
      let processed = 0
      for (const item of files) {
        if (signal.aborted) return
        if (seen.has(item.id)) continue
        seen.add(item.id)
        const result = await consume(item, shelf, signal)
        if (signal.aborted) return
        if (result === 'retry') failed.push(item.id)
        if (result === 'saved') filename = item.name
        const profile = item.profile ?? shelf.profile
        const counts = groups.get(profile) ?? { saved: 0, duplicate: 0, invalid: 0, retry: 0 }
        counts[result]++
        groups.set(profile, counts)
        processed++
      }
      if (processed) notify(summary(groups, filename))
      // The native side pages at ten. Never spin on a failed acknowledgement.
      if (failed.length >= 512) return
      if (processed && files.length === 10) requested = true
    }
  }

  function scan() {
    requested = true
    if (active || signal.aborted) return
    active = true
    previous = previous.then(async () => {
      try {
        await drain()
      } catch {
        if (!signal.aborted) fail()
      } finally {
        active = false
        if (requested && !signal.aborted) scan()
      }
    })
  }
  const visible = () => {
    if (!document.hidden) scan()
  }
  window.addEventListener('focus', scan, { signal })
  window.addEventListener('pageshow', scan, { signal })
  document.addEventListener('visibilitychange', visible, { signal })
  window.addEventListener('shared-books', scan, { signal })
  window.addEventListener('shared-books-error', fail, { signal })
  scan()
  return { retry: scan, stop: () => controller.abort() }
}
