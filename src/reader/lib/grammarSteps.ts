// The wire format remains plain text. Unformatted notes and older cached
// explanations are readable even when a line has no title or exact citation.
export function grammarSteps(explanation: string) {
  return Array.from(explanation.matchAll(/[^\r\n]+/gu), (match) => {
    const line = match[0].trim()
    const offset = match.index
    const parts = /^(>*)\s*([^｜|<>]{1,64})[｜|]\s*(.+)$/u.exec(line)
    return parts
      ? { offset, title: parts[2].trim(), text: parts[3], depth: Math.min(2, parts[1].length) }
      : { offset, title: '', text: line, depth: 0 }
  }).filter(({ text }) => text)
}
