import { anchorRect, nearestAnchor, sanitizeSpace } from 'gesture-os/space'
// ---8<---
const page = sanitizeSpace({
  v: 1,
  elements: [
    // held by a corner of the page
    { id: 'notes', kind: 'window', app: 'notes', width: 360, height: 480,
      at: { to: 'page', corner: 'top-left', x: 24, y: 24 } },
    // outside the right side of another element, tops aligned
    { id: 'clock', kind: 'window', app: 'clock', width: 240, height: 240,
      at: { to: 'element', id: 'notes', side: 'right', align: 'start', gap: 16, offset: 0 } },
    // held by a corner of the view: stays on screen when the page changes
    { id: 'dock', kind: 'control', control: 'dock', width: 200, height: 56,
      at: { to: 'view', corner: 'bottom-right', x: 16, y: 16 } },
  ],
})

const view = { width: 1280, height: 800 }
anchorRect({ to: 'view', corner: 'bottom-right', x: 16, y: 16 }, { width: 200, height: 56 }, view, () => undefined)
// { x: 1064, y: 728, width: 200, height: 56 }
nearestAnchor({ x: 1000, y: 20, width: 240, height: 200 }, view, 'page')
// { to: 'page', corner: 'top-right', x: 40, y: 20 }
