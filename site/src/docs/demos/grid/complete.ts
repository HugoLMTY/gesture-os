import { defineDemo } from '../define'

const chips = `
  #tray, .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  #tray button, .chip { min-height: 44px; padding: 0 18px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: grab; }
  #tray button:disabled, .chip:disabled { opacity: .45; cursor: default; }
`

export default defineDemo({
  height: 528,
  html: `<div id="tray"></div><p id="status" role="status"></p><div id="board"></div>`,
  css: `
    ${chips}
    /* The status line keeps the buttons further than \`placeMargin\` from the board. */
    #status { min-height: 24px; margin: 8px 0; }
    #board { position: relative; height: 384px }
    [data-gos-grid-tile] { display: grid; place-items: center; align-content: center; background: #8882; border-radius: 16px; cursor: grab; transition: transform .2s, width .2s, height .2s; }
    [data-gos-grid-tile] h3 { margin: 0 0 4px; font-size: 15px; }
    [data-gos-grid-tile] button { min-height: 44px; padding: 0 14px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
    [data-gos-dragging] { transition: none; z-index: 1; box-shadow: 0 12px 32px #0006; }
    [data-gos-grid-ghost] { z-index: 2; border: 2px dashed var(--primary); border-radius: 16px; }
    [data-gos-grid-resize] { position: absolute; right: 0; bottom: 0; width: 44px; height: 44px; cursor: nwse-resize; }
    [data-gos-grid-resize]::after { content: ''; position: absolute; right: 8px; bottom: 8px; width: 12px; height: 12px; border-right: 3px solid var(--muted-foreground); border-bottom: 3px solid var(--muted-foreground); }
  `,
  ambient: (s) => {
    const board = s.root.querySelector<HTMLElement>('#board')!
    const tray = s.root.querySelector<HTMLElement>('#tray')!
    const status = s.root.querySelector<HTMLElement>('#status')!
    return { board, tray, status }
  },
  // The component brings its own buttons, line and board: only their look is added.
  mastok: { height: 624, ambient: () => ({}), html: '', css: `.chip { margin-right: 8px; } [data-mhm-tile] { display: grid; place-items: center; }` },
})
