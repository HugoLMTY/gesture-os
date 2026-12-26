declare const board: HTMLElement
declare function nodeOf(id: string): HTMLElement
declare function save(tiles: GridTile[]): void
// ---8<---
import { createGrid, type GridTile } from 'gesture-os/grid'

let tiles: GridTile[] = [
  { id: 'clock', col: 0, row: 0, width: 2, height: 2 },
  { id: 'music', col: 2, row: 0, width: 4, height: 2 },
]

const grid = createGrid({ limits: { columns: 6, rows: 8 }, tiles })
grid.setHost(board)                                     // its size gives the cells theirs

for (const t of tiles) grid.mount({ id: t.id, root: nodeOf(t.id) })   // add grip and resize for handles

// without createGridStage: the grid computes, you place the tiles
const render = (plan: readonly GridTile[]) => {
  for (const t of plan) {
    const box = grid.box(t)                             // px in the host, null until it is measured
    if (!box) continue
    Object.assign(nodeOf(t.id).style, {
      transform: `translate(${box.x}px, ${box.y}px)`, width: `${box.width}px`, height: `${box.height}px`,
    })
  }
}
grid.on('metrics', () => render(tiles))                 // the host was measured or resized
grid.on('preview', (plan) => render(plan ?? tiles))     // while dragging: where everything would land

grid.on('commit', ({ tiles: next }) => {                // controlled: nothing changes until you give it back
  tiles = next
  grid.setTiles(next)
  render(next)
  save(next)
})
