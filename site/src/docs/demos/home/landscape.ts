import { defineDemo } from '../define'

export default defineDemo({
  height: 360,
  html: (s) => `
    <p class="hint">${s.t('The stage turns the grid with the shape of its box: open the demo alone and resize the window.', 'La grille tourne avec la forme de son cadre : ouvrez la démo seule et redimensionnez la fenêtre.')}</p>
    <div id="host"></div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 13px; }
    #host { position: relative; flex: 1; min-height: 0; border: 1px solid var(--border); border-radius: 12px; }
    [data-gos-home-tile] { display: grid; place-items: center; background: #8882; border-radius: 12px; }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    return { host }
  },
})
