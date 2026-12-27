import { createArrangements, type Layout } from 'gesture-os/layout'
declare const layout: Layout
// ---8<---
const KEY = 'app.arrangements.v1'

const read = (): unknown => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null }
}
const arrangements = createArrangements(layout, { initial: read() })
arrangements.subscribe(() => localStorage.setItem(KEY, JSON.stringify(arrangements.toJSON())))

const work = arrangements.save('Work')                 // what is on screen now
layout.addItem('export', 'right')                      // the user pins one more thing: "Work" has changed
if (arrangements.state().active?.changed) arrangements.update(work)

arrangements.choose('preset:sculpt')                   // one written in the layout; unsaved moves are set aside
arrangements.choose(null)                              // and come back

const removed = arrangements.remove(work)
if (removed) arrangements.insert(removed.arrangement, removed.index)   // undo
