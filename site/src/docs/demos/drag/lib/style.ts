// What the drag demos share: the layout of the frame and the states of a drag, drawn from the site's tokens.

export const base = `
  .demo { display: flex; flex-direction: column; gap: 10px; height: 100%; }
  .hint { margin: 0; color: var(--muted-foreground); font-size: 13px; }
  ul { margin: 0; padding: 8px; list-style: none; border: 1px dashed var(--border); border-radius: 12px; }
  button { min-height: 44px; padding: 0 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--foreground); cursor: pointer; }
  button:disabled { opacity: .45; cursor: default; }
  input[type='checkbox'] { width: 20px; height: 20px; margin: 0; }
  label { display: flex; align-items: center; gap: 8px; min-height: 44px; }
  [role='status'] { min-height: 1.4em; margin: 0; font-size: 13px; }
  dialog { padding: 12px; border: 1px solid var(--border); border-radius: 14px; background: var(--card); color: var(--foreground); }
  dialog[open] { display: grid; gap: 8px; min-width: 200px; }
`

/** The attribute rules of the drag guide, for the elements of the plain library. */
export const states = `
  [data-gos-drag] { cursor: grab; -webkit-touch-callout: none; user-select: none; -webkit-user-select: none; }
  [data-gos-dragging] { opacity: .35; }
  [data-gos-drop][data-gos-over]:not([data-gos-refused]) { outline: 2px solid var(--primary); outline-offset: -2px; }
  [data-gos-drag-active] [data-gos-drop][data-gos-refused] { opacity: .45; }
  [data-gos-drag-active], [data-gos-drag-active] * { cursor: grabbing !important; user-select: none !important; }
  [data-gos-ghost] { border-radius: 10px; background: var(--card); box-shadow: 0 10px 24px rgb(0 0 0 / .28); }
`

/** A card (a line that is dragged) and a folder (a place that takes it). */
export const card = 'display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 44px; padding: 0 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--card);'
export const folder = 'min-height: 44px; padding: 8px 12px; border: 1px dashed var(--border); border-radius: 12px; background: var(--muted);'
