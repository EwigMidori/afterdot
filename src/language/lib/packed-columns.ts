import { z } from 'zod'

const alphabet = 65_536
export const column = z.string().max(8_000_000)
export const offsets = z.object({
  positions: z.instanceof(Uint32Array),
  first: z.instanceof(Uint32Array).refine((value) => value.length === alphabet + 1),
  longest: z.instanceof(Uint8Array).refine((value) => value.length === alphabet),
  phrases: z.array(z.string()).max(10_000),
})
const invalid = () => new Error('本地词表格式无效')

export async function prepareColumns(
  forms: string,
  values: string,
  count: number,
  maxValue: number,
  cooperative: boolean,
) {
  const positions = new Uint32Array((count + 1) * 2)
  const first = new Uint32Array(alphabet + 1)
  const longest = new Uint8Array(alphabet)
  const phrases = new Set<string>()
  let formAt = 0
  let valueAt = 0
  let previous = ''
  let nextInitial = 0
  let start = performance.now()
  for (let i = 0; i < count; i++) {
    const end = forms.indexOf('\n', formAt)
    const valueEnd = values.indexOf('\n', valueAt)
    const length = end - formAt
    if (length < 1 || length > 72 || valueEnd < valueAt || valueEnd - valueAt > maxValue) throw invalid()
    const term = forms.slice(formAt, end)
    if (term <= previous) throw invalid()
    previous = term
    const space = term.indexOf(' ')
    if (space > 0) phrases.add(term.slice(0, space))
    const code = term.charCodeAt(0)
    while (nextInitial <= code) first[nextInitial++] = i
    longest[code] = Math.max(longest[code], length)
    formAt = end + 1
    valueAt = valueEnd + 1
    positions[2 * i + 2] = formAt
    positions[2 * i + 3] = valueAt
    if (cooperative && i % 1024 === 0 && performance.now() - start > 4) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0))
      start = performance.now()
    }
  }
  first.fill(count, nextInitial)
  if (formAt !== forms.length || valueAt !== values.length) throw invalid()
  return { positions, first, longest, phrases: Array.from(phrases) }
}

// Binary search only the interval for this first UTF-16 code unit.
export function findRow(
  { forms, positions, first, longest }: z.infer<typeof offsets> & { forms: string },
  values: string,
  term: string,
) {
  const code = term.charCodeAt(0)
  if (!term || term.length > longest[code]) return
  let begin = first[code]
  let end = first[code + 1]
  while (begin < end) {
    const middle = (begin + end) >>> 1
    const pos = middle * 2
    const value = forms.slice(positions[pos], positions[pos + 2] - 1)
    if (term === value)
      return { index: middle, value: values.slice(positions[pos + 1], positions[pos + 3] - 1) }
    if (value < term) begin = middle + 1
    else end = middle
  }
}
