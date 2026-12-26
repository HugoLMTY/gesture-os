import type { GridLimits, GridTile } from 'gesture-os/grid'
import { defineDemo } from '../define'

export default defineDemo({
  height: 320,
  html: '<div id="board"></div>',
  css: `
    #board { position: relative; height: 288px }
    [data-gos-grid-tile] { display: grid; place-items: center; align-content: center; gap: 4px; background: #8882; border-radius: 12px; cursor: grab; transition: transform .2s, width .2s, height .2s; }
  [data-gos-dragging] { transition: none; z-index: 1; box-shadow: 0 12px 32px #0006; cursor: grabbing; }
    .card h3 { margin: 0; font-size: 15px; }
    .card time { font-variant-numeric: tabular-nums; }
  `,
  ambient: (s) => {
    const limits: GridLimits = { columns: 6, rows: 4 }
    const tiles: GridTile[] = [
      { id: 'clock', col: 0, row: 0, width: 2, height: 2 },
      { id: 'music', col: 2, row: 0, width: 4, height: 2 },
    ]
    const board = s.root.querySelector<HTMLElement>('#board')!
    return { board, limits, tiles }
  },
})
