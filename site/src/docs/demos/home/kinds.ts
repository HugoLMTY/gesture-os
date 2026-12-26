import { defineDemo } from '../define'

export default defineDemo({
  height: 360,
  html: (s) => `
    <p class="hint">${s.t('Both pages of the document, side by side. The last line moved “milk” from the list to the grid.', 'Les deux pages du document, côte à côte. La dernière ligne a déplacé « milk » de la liste vers la grille.')}</p>
    <div id="host"></div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 13px; }
    #host { position: relative; flex: 1; min-height: 0; }
    /* The stage shows one page at a time: here both are laid side by side. */
    [data-gos-home-page] { display: block !important; border: 1px solid var(--border); border-radius: 12px; }
    [data-gos-home-page="todo"] { width: 38% !important; padding: 12px; }
    [data-gos-home-page="main"] { left: 40% !important; width: 60% !important; }
    [data-gos-home-tile] { display: grid; place-items: center; background: #8882; border-radius: 12px; }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    return { host }
  },
})
