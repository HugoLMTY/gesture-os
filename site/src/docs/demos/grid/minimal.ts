import { defineDemo } from '../define'

export default defineDemo({
  height: 352,
  html: '<div id="board"></div>',
  // The first two lines are those of the grid guide.
  css: `
    #board { position: relative; height: 320px }
    [data-gos-grid-tile] { background: #8882; border-radius: 12px }

    [data-gos-grid-tile] { display: grid; place-items: center; cursor: grab; transition: transform .2s, width .2s, height .2s; }
    [data-gos-dragging] { transition: none; z-index: 1; box-shadow: 0 12px 32px #0006; cursor: grabbing; }
  `,
  mastok: { height: 512, css: '[data-mhm-tile] { display: grid; place-items: center; }' },
})
