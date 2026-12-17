import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const ATTR = /data-gos-[a-z][a-z-]*/g

test('docs/space.md names the same data-gos-* attributes as src/space/dom.ts', () => {
  const doc = read('docs/space.md')
  const start = doc.indexOf('## Drawing it')
  assert.ok(start >= 0, 'the rendering section exists')
  const rest = doc.slice(start + 3)
  const end = rest.search(/\n## /)
  const section = end < 0 ? rest : rest.slice(0, end)
  const documented = new Set(section.match(ATTR) ?? [])
  const written = new Set(read('src/space/dom.ts').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n').match(ATTR) ?? [])
  assert.ok(documented.size > 5 && written.size > 5)
  for (const a of documented) assert.ok(written.has(a), `docs/space.md cites ${a}, which dom.ts does not use`)
  for (const a of written) assert.ok(documented.has(a), `dom.ts uses ${a}, which docs/space.md does not cite`)
})

test('the other documents do not cite the old data-gos-space-* names', () => {
  const old = /data-gos-space-(kind|layer|mount|max|grab|magnet|thumb)\b/
  for (const f of ['docs/space.md', 'docs/api.md', 'CHANGELOG.md', 'README.md', 'src/space/dom.ts', 'src/space/core.ts', 'src/space/index.ts']) {
    assert.equal(old.test(read(f)), false, f)
  }
})
