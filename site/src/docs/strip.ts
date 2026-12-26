/*
 * The displayed part of a file of docs/examples: the rule of `scripts/docs-examples/read.mjs`, for the page (which reads
 * the files as raw text). test/docs-examples.test.ts, at the root, holds the two to the same cases.
 */
export const MARKER = '// ---8<---'

export function strip(source: string, kind: 'ts' | 'vue'): string | null {
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  const marker = lines.findIndex((line) => line.trim() === MARKER)
  if (marker < 0) return kind === 'vue' ? lines.join('\n').trimEnd() : null
  let from = 0
  if (kind === 'vue') {
    const script = lines.findIndex((line) => /^<script\b[^>]*\bsetup\b/.test(line))
    if (script < 0 || script > marker) return null
    from = script + 1
  }
  return [...lines.slice(0, from), ...lines.slice(marker + 1)].join('\n').trimEnd()
}
