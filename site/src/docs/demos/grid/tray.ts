import type { GridLimits, GridTile } from 'gesture-os/grid'
import { defineDemo } from '../define'

const chips = `
  .chip { min-height: 44px; padding: 0 18px; margin-right: 8px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: grab; }
  .chip:disabled { opacity: .45; cursor: default; }
`

export default defineDemo({
  height: 440,
  // The names of the two widgets are data the example's buttons carry.
  html: `
    <div id="tray">
      <button type="button" class="chip" data-widget="photo">Photo</button>
      <button type="button" class="chip" data-widget="weather">Weather</button>
    </div>
    <div id="board"></div>`,
  css: `
    #tray { margin-bottom: 32px; }
    [data-widget] { touch-action: none }
    #board { position: relative; height: 320px }
    [data-gos-grid-tile] { display: grid; place-items: center; background: #8882; border-radius: 12px; cursor: grab; transition: transform .2s, width .2s, height .2s; }
    [data-gos-dragging] { transition: none; z-index: 1; box-shadow: 0 12px 32px #0006; }
    [data-gos-grid-ghost] { z-index: 2; border: 2px dashed var(--primary); border-radius: 12px; }
    ${chips}
  `,
  ambient: (s) => {
    const limits: GridLimits = { columns: 6, rows: 8 }
    const tiles: GridTile[] = [{ id: 'clock', col: 0, row: 0, width: 2, height: 2 }]
    const board = s.root.querySelector<HTMLElement>('#board')!
    const tray = s.root.querySelector<HTMLElement>('#tray')!
    return { board, limits, tiles, tray }
  },
  mastok: { ambient: () => ({}), height: 600, css: `[data-mhm-tile] { display: grid; place-items: center; } .chip { margin-right: 8px; } ${chips}` },
})
