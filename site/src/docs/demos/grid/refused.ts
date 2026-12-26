import type { GridLimits, GridTile } from 'gesture-os/grid'
import { defineDemo } from '../define'

export default defineDemo({
  height: 416,
  html: (s) => `<p class="hint">${s.t('Push a tile against an edge, resize it past its limit, or fill the board until nothing can be pushed.', 'Poussez une tuile contre un bord, redimensionnez-la au-delà de sa limite, ou remplissez le plateau.')}</p><p id="status" role="status"></p><div id="board"></div>`,
  css: `
    #board { position: relative; height: 288px }
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 13px; }
    #status { min-height: 24px; margin: 0 0 8px; font-weight: 600; }
    [data-gos-grid-tile] { display: grid; place-items: center; align-content: center; gap: 4px; background: #8882; border-radius: 12px; cursor: grab; transition: transform .2s, width .2s, height .2s; }
  [data-gos-dragging] { transition: none; z-index: 1; box-shadow: 0 12px 32px #0006; cursor: grabbing; }
  [data-gos-grid-resize] { position: absolute; right: 0; bottom: 0; width: 44px; height: 44px; cursor: nwse-resize; }
  [data-gos-grid-resize]::after { content: ''; position: absolute; right: 8px; bottom: 8px; width: 12px; height: 12px; border-right: 3px solid var(--muted-foreground); border-bottom: 3px solid var(--muted-foreground); }
  `,
  ambient: (s) => {
    const limits: GridLimits = {
      columns: 6,
      rows: 4,
      // Smallest and largest sizes, so that the reasons `min` and `max` can happen.
      sizeOf: () => ({ min: { w: 2, h: 2 }, max: { w: 4, h: 3 } }),
    }
    const tiles: GridTile[] = [
      { id: 'clock', col: 0, row: 0, width: 2, height: 2 },
      { id: 'music', col: 2, row: 0, width: 4, height: 2 },
    ]
    const board = s.root.querySelector<HTMLElement>('#board')!
    const status = s.root.querySelector<HTMLElement>('#status')!
    const tile = (el: HTMLElement, t: GridTile) => { el.textContent = t.id }
    return { board, limits, tiles, tile, status }
  },
})
