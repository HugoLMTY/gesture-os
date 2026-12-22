/** A comment of the sources, cut into what a page draws differently: paragraphs, lists and code. */
export interface Block {
  kind: 'text' | 'list' | 'code'
  lines: string[]
  /** A list: numbered rather than bulleted. */
  ordered?: boolean
}

const BULLET = /^\s*(?:[-*•]|(\d{1,2})\.)\s+/
const FENCE = /^\s*```/

export function blocks(doc: string): Block[] {
  const out: Block[] = []
  let current = null as Block | null
  let fenced = false
  const push = (kind: Block['kind'], line: string) => {
    if (current?.kind !== kind) out.push((current = { kind, lines: [] }))
    current.lines.push(line)
  }
  for (const line of doc.split('\n')) {
    const bullet = fenced ? null : BULLET.exec(line)
    if (FENCE.test(line)) {
      fenced = !fenced
      current = null
    } else if (fenced) push('code', line)
    else if (!line.trim()) current = null
    else if (bullet) {
      // One entry per bullet.
      push('list', line.slice(bullet[0].length))
      current!.ordered = bullet[1] !== undefined
    } else {
      if (current?.kind === 'list') current = null
      push('text', line.trim())
    }
  }
  return out
}

/** The first sentence of a comment: of its first paragraph, else of its first list item; never a marker or code. */
export function firstSentence(doc: string): string {
  const block = blocks(doc).find((b) => b.kind !== 'code')
  const paragraph = ((block?.kind === 'list' ? block.lines[0] : block?.lines.join(' ')) ?? '').replace(/\s+/g, ' ').trim()
  return paragraph.split(/(?<!\be\.g\.|\bi\.e\.|\bvs\.)(?<=[.!?])\s+(?=[A-Z`(-])/)[0] ?? ''
}

export const oneLine = (text: string) =>
  text
    .replace(/\s+/g, ' ')
    .replace(/\( /g, '(')
    .replace(/ \)/g, ')')
    .trim()

/** A long object value, one key per line. */
export function spread(value: string, max = 80): string {
  if (value.length <= max || !value.startsWith('{ ') || !value.endsWith(' }')) return value
  const parts: string[] = []
  let depth = 0
  let last = 2
  for (const match of value.slice(2, -2).matchAll(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|[([{]|[)\]}]|,\s*/g)) {
    if ('([{'.includes(match[0])) depth++
    else if (')]}'.includes(match[0])) depth--
    else if (match[0].startsWith(',') && !depth) {
      parts.push(value.slice(last, match.index + 2))
      last = match.index + 2 + match[0].length
    }
  }
  parts.push(value.slice(last, -2))
  return `{\n${parts.map((part) => `  ${part},`).join('\n')}\n}`
}
