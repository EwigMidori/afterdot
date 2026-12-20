const guide = /【テキスト中に現れる記号について】/u
const control = /［＃([^］\r\n]{1,240})］/gu
const heading = /［＃(?:「[^」]{1,140}」は)?(?:同行|窓)?[大中小]見出し］/u
const pronunciation = /(?:｜([^｜《》\r\n]{1,80})|([\p{Script=Han}々ヶ〆〇]{1,36}))《([^《》\r\n]{1,72})》/gu
const separators = /^-{16,}\s*$/u
const notText = /[^\P{Cc}\r\n\t\f]/u

function decodeText(bytes: Uint8Array) {
  const utf16 =
    bytes[0] === 0xff && bytes[1] === 0xfe
      ? 'utf-16le'
      : bytes[0] === 0xfe && bytes[1] === 0xff
        ? 'utf-16be'
        : undefined
  try {
    return new TextDecoder(utf16 ?? 'utf-8', { fatal: true }).decode(bytes)
  } catch (cause) {
    try {
      const raw = new TextDecoder('shift_jis', { fatal: true }).decode(bytes)
      // Legacy files without a recognizable header may be a different encoding.
      if (guide.test(raw.slice(0, 8192))) return raw
    } catch (decodeError) {
      throw new Error('文本编码无法识别，请另存为 UTF-8 后导入。', { cause: decodeError })
    }
    throw new Error('文本编码无法识别，请另存为 UTF-8 后导入。', { cause })
  }
}

export async function readTextSource(source: File) {
  const raw =
    typeof source.arrayBuffer === 'function'
      ? decodeText(new Uint8Array(await source.arrayBuffer()))
      : await source.text()
  const decoded = raw.trimEnd()
  const text = decoded.endsWith(String.fromCharCode(26)) ? decoded.slice(0, -1) : decoded
  if (notText.test(text)) throw new Error('文件包含二进制数据，请选择纯文本。')
  const intro = text.slice(0, 8192)
  if (!guide.test(intro)) return { text, ruby: /｜[^｜《》\r\n]{1,80}《[^《》\r\n]{1,72}》/u.test(intro) }
  const headers = intro.split(/\r\n?|\n/u)
  const start = headers.findIndex((line) => separators.test(line))
  const end = headers.findIndex((line, i) => i > start && separators.test(line))
  if (start < 1 || end < 0) return { text, ruby: true }
  const [title, ...credits] = headers
    .slice(0, start)
    .map((line) => line.trim())
    .filter(Boolean)
  const body = text.slice(text.indexOf(headers[end], text.search(guide)) + headers[end].length)
  return { text: body, ruby: true, metadata: { title, author: credits.at(-1) } }
}

export function formatAozoraLine(text: string) {
  const isHeading = heading.test(text)
  const stripped = text
    .replace(control, (_, note: string) => {
      // Input notes describe uncommon glyphs, emphasis, and layout commands.
      const original = note.match(/U\+([0-9a-f]{4,6})/iu)
      if (original) {
        const point = Number.parseInt(original[1], 16)
        if (point >= 0x3400 && point <= 0x323af) return String.fromCodePoint(point)
      }
      return ''
    })
    .trim()
  return { text: stripped, isHeading }
}

function escaped(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

export function rubyBoundary(text: string, end: number) {
  // A complete annotation may include 80 base characters plus 72 ruby characters.
  const margin = 320
  const windowStart = Math.max(0, end - margin)
  const sample = text.slice(windowStart, end + margin)
  for (const item of sample.matchAll(pronunciation)) {
    const start = windowStart + item.index
    if (start < end && start + item[0].length > end) return start
  }
  return end
}

export function stripRuby(text: string) {
  return text.replace(pronunciation, '$1$2')
}

export function renderTextLine(text: string, ruby: boolean) {
  if (!ruby) return escaped(text)
  let html = ''
  let offset = 0
  for (const match of text.matchAll(pronunciation)) {
    html += escaped(text.slice(offset, match.index))
    html += `<ruby>${escaped(match[1] ?? match[2])}<rt>${escaped(match[3])}</rt></ruby>`
    offset = match.index + match[0].length
  }
  return html + escaped(text.slice(offset))
}
