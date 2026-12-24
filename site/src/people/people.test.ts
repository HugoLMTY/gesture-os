/// <reference types="node" />
// A person's scene is loaded when chosen, so the people files repeat its score: this keeps the two in step.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const list = (text: string) => [...text.matchAll(/'([^']+)'/g)].map((m) => m[1])

/** What a text gives as `beats`, `rest`, `pace` and `close`. */
function scoreIn(text: string) {
  return {
    beats: list(/beats: \[([^\]]*)\]/.exec(text)?.[1] ?? ''),
    rest: /rest: '([^']+)'/.exec(text)?.[1],
    pace: Number(/pace: (\d+)/.exec(text)?.[1]),
    close: /close: true/.test(text),
  }
}

for (const file of readdirSync(here).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))) {
  const text = readFileSync(join(here, file), 'utf8')
  for (const block of text.split(/\n {2}\{\n/).slice(1)) {
    const id = /id: '([^']+)'/.exec(block)?.[1]
    const path = /import\('([^']+\.vue)'\)/.exec(block)?.[1]
    // The first person of an hour spreads the score of the moment's scene: nothing is repeated.
    if (!id || !path) continue
    test(`${file}: ${id} plays the score of ${path}`, () => {
      const scene = /export const score = \{([\s\S]*?)\n\}/.exec(readFileSync(join(here, path), 'utf8'))?.[1]
      assert.ok(scene, 'the scene exports its score')
      const [mine, theirs] = [scoreIn(block), scoreIn(scene)]
      assert.ok(theirs.beats.length > 1 && theirs.beats.includes(theirs.rest ?? ''))
      assert.deepEqual(mine, theirs)
    })
  }
}
