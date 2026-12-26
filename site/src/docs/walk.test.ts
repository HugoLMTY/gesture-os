/// <reference types="node" />
// The walk through the guides' examples: the reader on a made-up guide, the rule, and the real guides and modules.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { readGuide, readGuides } from '../../guide-walk.ts'
import { EXAMPLES } from '../../examples-vite.ts'
import type { ModuleDoc } from './contract.ts'
import { walkOf } from './walk.ts'

const GUIDE = `
<div align="center">

# Widgets

**Tiles.**

</div>

## Minimal

<!-- example: widgets/minimal -->
\`\`\`ts
# not a heading
<!-- example: widgets/in-a-fence -->
\`\`\`
<!-- /example -->

The host needs a size, e.g. \`480px\`. It has no padding.

## Step by step

### Who may send, and what: \`accept\`?

A [light view](light.md) is **enough**. More words.

<!-- example: widgets/accept -->
\`\`\`ts
\`\`\`
<!-- /example -->

### Edges & placement

<!-- example: widgets/edges -->
<!-- /example -->

Three pieces are needed:

- one

<!-- example: widgets/placement -->
<!-- /example -->

### Minimal

<!-- example: widgets/minimal -->
<!-- /example -->
<!-- example: widgets/again -->
<!-- /example -->
`

test('the reader lists each example under its heading, once, with the first sentence', () => {
  const walk = readGuide(GUIDE)
  assert.equal(walk.title, 'Widgets')
  assert.deepEqual(walk.examples, [
    { id: 'widgets/minimal', heading: 'Minimal', anchor: 'minimal', note: 'The host needs a size, e.g. `480px`.' },
    { id: 'widgets/accept', heading: 'Who may send, and what: `accept`?', anchor: 'who-may-send-and-what-accept', note: 'A light view is enough.' },
    { id: 'widgets/edges', heading: 'Edges & placement', anchor: 'edges--placement', note: 'Three pieces are needed.' },
    { id: 'widgets/placement', heading: 'Edges & placement', anchor: 'edges--placement' },
    // A repeated heading gets its own anchor; the example already listed is not listed again.
    { id: 'widgets/again', heading: 'Minimal', anchor: 'minimal-1' },
  ])
})

test('the rule: whole guides or single examples, in the guides’ order, each once', () => {
  const at = (id: string) => ({ id, heading: id, anchor: id })
  const guides = {
    'a.md': { title: 'A', examples: [at('a/one'), at('a/vue'), at('b/shared')] },
    'b.md': { title: 'B', examples: [at('b/shared'), at('b/two')] },
  }
  const ids = (wanted: string[]) => walkOf(wanted, guides).map((g) => [g.guide, g.examples.map((e) => e.id)])
  assert.deepEqual(ids(['a.md']), [['a.md', ['a/one', 'a/vue', 'b/shared']]])
  assert.deepEqual(ids(['b', 'a']), [['b.md', ['b/shared', 'b/two']], ['a.md', ['a/one', 'a/vue']]])
  assert.deepEqual(ids(['a/vue', 'b/shared', 'nothing/here']), [['a.md', ['a/vue']], ['b.md', ['b/shared']]])
})

test('every example of a guide has its file, and every module page walks through some', async () => {
  const guides = readGuides()
  for (const [file, walk] of Object.entries(guides))
    for (const { id, heading } of walk.examples) {
      assert.ok(existsSync(join(EXAMPLES, `${id}.ts`)), `${file}: no docs/examples/${id}.ts`)
      assert.ok(heading, `${file}: ${id} sits under no heading`)
    }
  const folder = new URL('./modules/', import.meta.url)
  for (const file of readdirSync(folder)) {
    const doc: ModuleDoc = (await import(new URL(file, folder).href)).default
    const wanted = doc.examples ?? [doc.guide]
    const shown = walkOf(wanted, guides).flatMap((g) => g.examples.map((e) => e.id))
    assert.ok(shown.length, `${file}: nothing to walk through`)
    for (const entry of wanted) {
      if (entry.includes('/')) assert.ok(shown.includes(entry), `${file}: no guide shows ${entry}`)
      else assert.ok(guides[entry.endsWith('.md') ? entry : `${entry}.md`], `${file}: no examples in ${entry}`)
    }
  }
})
