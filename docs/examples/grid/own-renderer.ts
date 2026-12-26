import type { GridLimits, GridTile } from 'gesture-os/grid'
declare const board: HTMLElement
declare const limits: GridLimits                  // { columns: 6, rows: 8 }
declare const tiles: GridTile[]
/** The tile's element, absolutely positioned in the board, with a `.grip` and a `.corner` in it. */
declare function nodeOf(id: string): HTMLElement
// ---8<---
import { createGrid } from 'gesture-os/grid'

const grid = createGrid({ limits, tiles })
grid.setHost(board)                              // its size gives the cells theirs

for (const { id } of tiles) {
  const root = nodeOf(id)
  grid.mount({
    id,
    root,                                        // drag (mouse), hold then drag (finger), tap
    grip: root.querySelector<HTMLElement>('.grip')!,      // drags at once, finger included
    resize: root.querySelector<HTMLElement>('.corner')!,  // resizes
  })
}

const draw = () => {
  for (const tile of grid.preview ?? grid.tiles) {       // while dragging: where everything would land
    const held = grid.track?.id === tile.id ? grid.track.box : null
    const box = held ?? grid.box(tile)                   // the dragged tile follows the pointer
    if (!box) continue                                   // the host has no size yet
    Object.assign(nodeOf(tile.id).style, {
      transform: `translate(${box.x}px, ${box.y}px)`, width: `${box.width}px`, height: `${box.height}px`,
    })
  }
}
for (const type of ['metrics', 'preview', 'track', 'tiles'] as const) grid.on(type, draw)
draw()

grid.on('commit', ({ tiles: next }) => grid.setTiles(next))   // nothing changes until you give it back
