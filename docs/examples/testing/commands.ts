// ---8<---
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCommands } from 'gesture-os'

test('Ctrl+Z and a three-finger tap both undo', () => {
  const os = createCommands({ bindings: { undo: ['key:Mod+Z', 'touch3:tap'] } })
  let undone = 0
  os.command('undo', () => { undone++; return true })

  assert.equal(os.trigger('key:Mod+Z'), true)          // what attachKeys sends for Ctrl+Z (⌘Z on a Mac)
  assert.equal(os.trigger('touch3:tap'), true)
  assert.equal(os.trigger('key:Mod+Y'), false)         // nothing bound: not taken
  assert.equal(undone, 2)
})
