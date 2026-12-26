import type { Panels } from 'gesture-os/panels'
declare const panels: Panels
declare const root: HTMLElement
declare const bar: HTMLElement
declare const grip: HTMLButtonElement                       // inside root
declare const body: HTMLElement                             // the scrolling part of root
declare const wider: HTMLButtonElement
// ---8<---
const inspector = panels.define({
  id: 'inspector',
  width: 320,
  resize: 'xy',                                             // 'x' is the default, 'none' removes resizing
  minWidth: 'content',                                      // as narrow as it goes with nothing cut off
  defaultPosition: { anchor: 'top-right', x: 8, y: 8 },
})
inspector.mount({ root, bar, resize: grip, content: body })

wider.onclick = () => inspector.grow(40)
inspector.on('change', ({ canGrow }) => { wider.disabled = !canGrow.right })
