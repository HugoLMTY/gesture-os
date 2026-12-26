import type { GridLimits, GridTile, SizeRange } from 'gesture-os/grid'
import { defineDemo } from '../define'

export default defineDemo({
  height: 320,
  html: '<div id="board"></div>',
  css: `
    #board { position: relative; height: 100% }
    [data-gos-grid-tile] { display: grid; place-items: center; align-content: center; gap: 4px; background: #8882; border-radius: 12px; cursor: grab; transition: transform .2s, width .2s, height .2s; }
  [data-gos-dragging] { transition: none; z-index: 1; box-shadow: 0 12px 32px #0006; cursor: grabbing; }
  `,
  ambient: (s) => {
    const limits: GridLimits = { columns: 6, rows: 8 }
    const tiles: GridTile[] = [
      { id: 'clock', col: 0, row: 0, width: 2, height: 2 },
      { id: 'music', col: 2, row: 0, width: 4, height: 2 },
    ]
    const board = s.root.querySelector<HTMLElement>('#board')!
    const tile = (el: HTMLElement, t: GridTile) => { el.textContent = t.id }
    const sizes: Record<string, SizeRange> = {
      clock: { min: { w: 1, h: 1 }, max: { w: 4, h: 2 } },
      music: { min: { w: 2, h: 2 }, max: { w: 6, h: 4 } },
    }
    // The frame is the screen: on a narrow one it is portrait, on a wide one landscape.
    s.say(s.t('The layout follows the shape of this frame', 'La disposition suit la forme de ce cadre'))
    const save = (next: GridTile[]) => s.say(`save(${next.map((t) => `${t.id} ${t.col},${t.row}`).join(' · ')})`)
    return { board, limits, tiles, tile, sizes, save }
  },
})
