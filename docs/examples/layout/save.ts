import type { Layout } from 'gesture-os/layout'
declare const layout: Layout
// ---8<---
const KEY = 'app.layout.v1'

try {
  const saved = localStorage.getItem(KEY)
  if (saved) layout.restore(JSON.parse(saved))     // unknown ids are ignored
} catch { /* unreadable: keep the layout as written */ }

let last = ''
layout.subscribe(() => {
  const next = JSON.stringify(layout.snapshot())   // { v, mode, collapsed, tools, detents, overrides }
  if (next !== last) localStorage.setItem(KEY, (last = next))
})

layout.moveItem('layers', 'bottom', 2)             // the user's own arrangement
layout.resetItems('bottom')                        // one zone back to the spec; no argument: all
