// ---8<---
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDragCore } from 'gesture-os/drag'

test('a folder does not go into itself', () => {
  const core = createDragCore<string, string>({ accept: (source, target) => source !== target })
  core.press('lessons')                    // sources and targets are any values
  core.lift(['lessons', 'misc'])           // every target is validated here
  core.hover('lessons')
  assert.deepEqual(core.end(), { type: 'cancel', source: 'lessons', reason: 'refused' })
})
