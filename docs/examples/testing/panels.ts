// ---8<---
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPanelsCore, type PanelStore } from 'gesture-os/panels'
import { fakeClock } from './fake-clock.ts'

test('panels place themselves and save', async () => {
  const saved: Record<string, unknown>[] = []
  const store: PanelStore = {
    load: () => ({}),
    save: async (_scope, changed) => { saved.push(changed); return 'saved' },
  }
  const clock = fakeClock()
  const panels = createPanelsCore({ store, autosave: false, setTimeout: clock.setTimer, clearTimeout: clock.clearTimer })
  await panels.ready
  panels.setHostBox({ width: 1200, height: 800 })      // the sizes a browser would measure
  const layers = panels.define({ id: 'layers', width: 280 })
  panels.reportGeometry('layers', { width: 280, height: 320 })

  layers.moveTo(400, 200)
  assert.equal(panels.dirty, true)
  assert.equal(await panels.save(), 'saved')
  assert.deepEqual(Object.keys(saved[0]!), ['layers'])
})
