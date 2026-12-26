import { createLayout } from 'gesture-os/layout'
import { defineDemo } from '../define'

export default defineDemo({
  height: 420,
  html: (s) => `<div class="host" id="host"><p class="hint">${s.t('The example draws these bars: fold the right one, press “Delete” twice.', 'C’est l’exemple qui dessine ces barres : repliez celle de droite, appuyez deux fois sur « Delete ».')}</p></div>`,
  css: `
    .host { position: relative; height: 100%; overflow: hidden; border: 1px dashed var(--border); border-radius: 12px; }
    nav[data-zone] { position: absolute; z-index: 2; display: flex; gap: 6px; padding: 6px; border: 1px solid var(--border); border-radius: 14px; background: var(--card); }
    nav[data-zone="bottom"] { left: 50%; bottom: 36px; translate: -50% 0; width: max-content; max-width: calc(100% - 12px); overflow-x: auto; }
    nav[data-zone="right"] { right: 6px; top: 6px; flex-direction: column; }
    nav [role="group"] { display: flex; flex-direction: inherit; gap: 2px; }
    nav hr { align-self: stretch; margin: 0; border: 0; border-left: 1px solid var(--border); }
    nav[data-zone="right"] hr { border-left: 0; border-top: 1px solid var(--border); }
    nav button, .btn { position: relative; flex: none; min-width: 44px; min-height: 44px; padding: 0 10px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--foreground); cursor: pointer; touch-action: none; user-select: none; -webkit-user-select: none; }
    nav button[aria-pressed="true"], nav button[aria-expanded="true"] { background: var(--primary); color: var(--primary-foreground); }
    nav button:disabled, .btn:disabled { opacity: .4; cursor: default; }
    .hint { margin: 0; padding: 8px 10px; font-size: 13px; color: var(--muted-foreground); }
    nav [data-badge]::after { content: attr(data-badge); position: absolute; top: 0; right: 2px; font-size: 10px; }
    nav [data-armed] { background: var(--destructive); color: var(--destructive-foreground); }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    let grid = false
    let count = 2
    const layout = createLayout(host, {
      version: 1,
      zones: {
        bottom: { kind: 'dock', items: ['select', 'pen', '|', 'grid'] },
        right: { kind: 'rail', collapsible: true, items: [['undo', 'redo'], 'trash'] },
      },
      items: {
        select: { type: 'tool', icon: 'mouse-pointer', label: 'Select' },
        pen: { type: 'tool', icon: 'pen', label: 'Pen' },
        grid: { type: 'toggle', icon: 'grid-3x3', label: 'Grid', active: 'grid' },
        undo: { type: 'action', icon: 'undo-2', label: 'Undo', badge: 'count' },
        redo: { type: 'action', icon: 'redo-2', label: 'Redo', when: 'canRedo' },
        trash: { type: 'action', icon: 'trash-2', label: 'Delete', activeLabel: 'Sure?', confirm: true },
      },
    }, {
      state: () => ({ grid, count, canRedo: false }),
      actions: {
        grid: () => { grid = !grid; layout.refresh(); return true },
        undo: () => { count = Math.max(0, count - 1); layout.refresh(); return true },
        trash: () => { s.say(s.t('deleted', 'supprimé')); layout.refresh(); return true },
      },
    })
    return { layout, host }
  },
})
