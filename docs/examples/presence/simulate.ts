// ---8<---
import { createMemoryHub, createPresence, createSimulation } from 'gesture-os/presence'

const hub = createMemoryHub()
const me = createPresence({ transport: hub.join({ name: 'Me' }) })
me.on('cursor', ({ id, cursor }) => console.log(me.get(id)?.name, cursor?.x, cursor?.y))

const sim = createSimulation({ hub, participants: [{ name: 'Grace', loop: true, steps: [
  { at: 0, cursor: { x: 0.2, y: 0.2 } },
  { at: 800, cursor: { x: 0.6, y: 0.4, down: true } },
  { at: 1500, op: ['comment:add', { text: 'here?' }] },
] }] })
sim.start()
