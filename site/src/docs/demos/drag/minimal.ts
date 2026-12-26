import { defineDemo } from '../define'

const lists = `
  ul { flex: 1; min-width: 0; margin: 0; padding: 8px; list-style: none; border: 1px dashed var(--border); border-radius: 12px; }
  li { display: flex; align-items: center; min-height: 44px; margin-bottom: 8px; padding: 0 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); cursor: grab; }
`

export default defineDemo({
  height: 260,
  html: `
    <div id="board">
      <ul data-gos-drop><li data-gos-drag>Rose</li><li data-gos-drag>Zebra</li></ul>
      <ul data-gos-drop></ul>
    </div>`,
  // The attribute rules are those of the drag guide.
  css: `
    #board { display: flex; gap: 12px; height: 100%; }
    ${lists}
    [data-gos-dragging] { opacity: .35 }
    [data-gos-drop][data-gos-over]:not([data-gos-refused]) { outline: 2px solid var(--primary) }
    [data-gos-drag-active], [data-gos-drag-active] * { cursor: grabbing !important; user-select: none !important }
    [data-gos-drag] { -webkit-touch-callout: none; user-select: none; -webkit-user-select: none }
  `,
  mastok: { css: `.mdrag { display: flex; gap: 12px; height: 100%; } ${lists}` },
})
