import type { Transport } from 'gesture-os/transport'
declare const transport: Transport
declare const view: { zoom: number; grid: boolean }
declare function redraw(): void
// ---8<---
import { createCommands } from 'gesture-os'
import { createPresence } from 'gesture-os/presence'

const os = createCommands()
os.value('zoom', { range: [0.5, 4], get: () => view.zoom, set: (v) => { view.zoom = v; redraw() } })
os.toggle('grid', { get: () => view.grid, set: (v) => { view.grid = v; redraw() } })

const presence = createPresence({ transport, session: 'project-42', os, settings: ['zoom', 'grid'] })
presence.on('setting', ({ name, value, from }) => console.log(from, name, value))

export const toggleGrid = () => os.run('grid')              // a change made through the commands reaches the others
