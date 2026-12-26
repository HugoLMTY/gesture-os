// ---8<---
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createLayoutCore } from 'gesture-os/layout'

test('the layout routes taps and follows the state', () => {
  const state = { canUndo: false }
  const layout = createLayoutCore({
    version: 1,
    zones: { right: { kind: 'rail', items: ['undo'] } },
    items: { undo: { type: 'action', icon: 'undo-2', label: 'Undo', key: 'Mod+Z', when: 'canUndo' } },
  }, { state: () => state })
  let undone = 0
  layout.commands.command('undo', () => { undone++; return true })

  const undoView = () => {
    const entry = layout.view().zones[0]!.entries[0]!
    return entry.type === 'item' ? entry.item : null
  }
  assert.equal(undoView()?.enabled, false)
  assert.equal(layout.emit('undo', 'tap'), false)      // greyed out: emits nothing

  state.canUndo = true
  layout.refresh()
  assert.equal(undoView()?.enabled, true)
  assert.equal(layout.emit('undo', 'tap'), true)
  assert.equal(undone, 1)
})
