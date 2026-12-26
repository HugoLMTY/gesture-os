import type { Layout } from 'gesture-os/layout'
declare const layout: Layout           // its spec has send: { type: 'action', icon: 'send', label: 'Send', drag: true }
declare const ghost: HTMLElement
// ---8<---
layout.on('send:drag', (e) => {
  if (e.phase === 'start') ghost.hidden = false
  ghost.style.transform = `translate(${(e.at?.x ?? 0)}px, ${(e.at?.y ?? 0)}px)`
  if (e.phase === 'end') {
    ghost.hidden = true
    if (!e.cancelled) console.log('dropped at', e.at, 'after', e.dx, e.dy)
  }
})

layout.on('send:tap', () => { console.log('sent') })   // a press that does not move is still a tap
