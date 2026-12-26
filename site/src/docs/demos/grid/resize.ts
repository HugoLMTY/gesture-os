import type { GridLimits, GridTile } from 'gesture-os/grid'
import { defineDemo } from '../define'

export default defineDemo({
  height: 560,
  html: (s) => `<p class="hint">${s.t('Resize a tile by its corner. Its slider keeps its own gesture.', 'Redimensionnez une tuile par son coin. Son curseur garde son propre geste.')}</p><div id="board"></div>`,
  css: `
    #board { position: relative; height: 480px }
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 13px; }
    [data-gos-grid-tile] { display: grid; place-items: center; align-content: center; gap: 4px; background: #8882; border-radius: 12px; cursor: grab; transition: transform .2s, width .2s, height .2s; }
  [data-gos-dragging] { transition: none; z-index: 1; box-shadow: 0 12px 32px #0006; cursor: grabbing; }
  [data-gos-grid-resize] { position: absolute; right: 0; bottom: 0; width: 44px; height: 44px; cursor: nwse-resize; }
  [data-gos-grid-resize]::after { content: ''; position: absolute; right: 8px; bottom: 8px; width: 12px; height: 12px; border-right: 3px solid var(--muted-foreground); border-bottom: 3px solid var(--muted-foreground); }
    [data-gos-grid-tile] input { width: 80%; min-height: 44px; cursor: pointer; }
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
