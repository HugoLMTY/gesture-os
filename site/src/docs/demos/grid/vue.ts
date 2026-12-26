import type { GridLimits, GridTile } from 'gesture-os/grid'
import { defineDemo } from '../define'

export default defineDemo({
  height: 512,
  html: '<div id="board"></div>',
  css: `
    #board { position: relative; height: 480px }
    .tile { top: 0; left: 0; display: grid; place-items: center; background: #8882; border-radius: 12px; cursor: grab; transition: transform .2s, width .2s, height .2s; }
    .tile.dragging { transition: none; z-index: 1; box-shadow: 0 12px 32px #0006; }
    .grip, .corner { position: absolute; min-width: 44px; min-height: 44px; border: 0; background: none; color: var(--muted-foreground); font-size: 11px; }
    .grip { top: 0; left: 0; cursor: grab; }
    .corner { right: 0; bottom: 0; cursor: nwse-resize; }
  `,
  ambient: (s) => {
    const limits: GridLimits = { columns: 6, rows: 8 }
    const tiles: GridTile[] = [
      { id: 'clock', col: 0, row: 0, width: 2, height: 2 },
      { id: 'music', col: 2, row: 0, width: 4, height: 2 },
    ]
    const board = s.root.querySelector<HTMLElement>('#board')!
    return { board, limits, tiles }
  },
})
