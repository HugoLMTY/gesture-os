import { createApp, type Component } from 'vue'
import { defineDemo } from '../define'

export default defineDemo({
  height: 200,
  html: (s) => `
    <p class="hint">${s.t('The first buttons are the pages, the others the tiles of the page shown.', 'Les premiers boutons sont les pages, les suivants les tuiles de la page affichée.')}</p>
    <div id="root"></div>`,
  css: `
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 13px; }
    #root { display: flex; flex-wrap: wrap; gap: 8px; }
    #root button { min-height: 44px; padding: 0 18px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
  `,
  ambient: () => {
    const props = { saved: { v: 1, pages: [
      { id: 'main', kind: 'grid', tiles: [{ id: 'clock', type: 'widget', ref: 'clock', col: 0, row: 0, width: 2, height: 2 }] },
      { id: 'music', kind: 'grid', tiles: [{ id: 'player', type: 'widget', ref: 'player', col: 0, row: 0, width: 3, height: 2 }] },
    ] } }
    return { props }
  },
  // The example only exports its component: the demo mounts it.
  ready: (stage, module) => {
    createApp(module.Screen as Component).mount(stage.root.querySelector('#root')!)
  },
})
