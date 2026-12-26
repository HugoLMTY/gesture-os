import type { Panels, PanelEdge } from 'gesture-os/panels'
declare const panels: Panels
declare function rootOf(id: string): HTMLElement
// ---8<---
const towards: Record<PanelEdge, string> = { left: '-4px 0', right: '4px 0', top: '0 -4px', bottom: '0 4px' }

panels.on('refused', ({ id, edge, reason, fresh }) => {
  if (!fresh) return                                        // a drag still held against the same side
  // `translate` adds to the `transform` the panel is placed with
  rootOf(id).animate([{ translate: '0 0' }, { translate: towards[edge] }, { translate: '0 0' }], 220)
  console.info(`${id} stopped on the ${edge}: ${reason}`)
})
