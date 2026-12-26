// The code examples of the documentation: one file each, `docs/examples/<guide>/<name>.ts`, with an optional
// `<name>.mastok.vue` beside it. What a reader sees is the file without its hidden part. The site has the same rule in
// TypeScript (site/src/docs/strip.ts); test/docs-examples.test.ts holds them to the same cases.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const EXAMPLES = fileURLToPath(new URL('../../docs/examples/', import.meta.url))
export const MARKER = '// ---8<---'

/**
 * The displayed part of an example. A `.ts` file hides everything up to and including the marker line; a `.vue` file
 * hides the start of its `<script setup lang="ts">` up to and including the marker, and is shown whole without one.
 * `null` when a `.ts` file has no marker.
 */
export function strip(source, kind) {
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

/** Every example id (`grid/minimal`), sorted, with which of the two files it has. */
export function listExamples() {
  const found = new Map()
  for (const guide of readdirSync(EXAMPLES, { withFileTypes: true })) {
    if (!guide.isDirectory()) continue
    for (const file of readdirSync(join(EXAMPLES, guide.name))) {
      const match = /^(.+?)(\.mastok\.vue|\.ts)$/.exec(file)
      if (!match) continue
      const id = `${guide.name}/${match[1]}`
      const entry = found.get(id) ?? { id, ts: false, mastok: false }
      entry[match[2] === '.ts' ? 'ts' : 'mastok'] = true
      found.set(id, entry)
    }
  }
  return [...found.values()].sort((a, b) => a.id.localeCompare(b.id))
}

function read(file, kind) {
  let source
  try {
    source = readFileSync(join(EXAMPLES, file), 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return undefined
    throw error
  }
  const shown = strip(source, kind)
  if (shown === null) throw new Error(`docs/examples/${file}: the line \`${MARKER}\` is missing or misplaced`)
  return shown
}

/** `{ id, code, mastok? }`: the texts as displayed. Throws when the example does not exist. */
export function readExample(id) {
  const code = read(`${id}.ts`, 'ts')
  if (code === undefined) throw new Error(`no example ${id}: docs/examples/${id}.ts does not exist`)
  const mastok = read(`${id}.mastok.vue`, 'vue')
  return mastok === undefined ? { id, code } : { id, code, mastok }
}
