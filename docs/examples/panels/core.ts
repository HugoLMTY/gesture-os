declare function draw(rect: { x: number; y: number; width: number; height: number }): void
// ---8<---
import { createPanelsCore } from 'gesture-os/panels'

const core = createPanelsCore({ autosave: false })
const logs = core.define({ id: 'logs', width: 200, defaultPosition: { anchor: 'bottom-right', x: 8, y: 8 } })
logs.on('change', () => draw(logs.rect))

// you say how big things are; the DOM controller measures this for you
core.setHostBox({ width: 800, height: 600 })
core.reportGeometry('logs', { width: 200, height: 120 })    // logs.rect: x 592, y 472

logs.moveTo(900, 40)                                        // held at the edge: x 592
logs.collapse()
core.reportGeometry('logs', { width: 200, height: 40 })     // what you draw when it is collapsed
