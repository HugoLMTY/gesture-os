type Tile = { id: string }
declare function tileAt(x: number, y: number): Tile | null
declare function choose(t: Tile, actor: string): void
// ---8<---
import { createPointerField } from 'gesture-os'

const field = createPointerField<Tile>({ targetAt: (x, y) => tileAt(x, y) })

field.on('tap', (e) => (e.target ? (choose(e.target, e.actor), true) : false))

// every frame: the whole list of cursors (hands, players, sensors)
field.sync([
  { actor: 'ann', x: 120, y: 80, down: true },
  { actor: 'bob', x: 340, y: 200 },
])
