import type { Panels } from 'gesture-os/panels'
declare const panels: Panels
declare const toolbar: HTMLElement
declare const drawer: HTMLElement
// ---8<---
import { markObstacle } from 'gesture-os/panels'

const unmark = markObstacle(toolbar)                        // every controller, present and future
const stop = panels.trackObstacle('drawer', drawer, {       // this controller only
  gap: 12,                                                  // px kept around it. Default 8
  snap: false,                                              // a dropped panel does not stick to it
  pass: false,                                              // a wall: a drag cannot push a panel behind it
})
panels.setObstacle('legend', { x: 16, y: 400, width: 220, height: 64 })   // a rectangle of the host, no element

/** When the toolbar, the drawer and the legend go away. */
export function removeObstacles() {
  unmark()
  stop()
  panels.setObstacle('legend', null)
}
