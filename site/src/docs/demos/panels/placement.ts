import { defineDemo } from '../define'

export default defineDemo({
  height: 520,
  html: (s) => `
    <div class="col">
      <div>
        <button type="button" class="btn" id="toggle">${s.t('Show / hide the strip', 'Montrer / masquer la bande')}</button>
        <button type="button" class="btn" id="arrange" disabled>${s.t('Rearrange', 'Réorganiser')}</button>
      </div>
      <p class="hint">${s.t('Move a panel, then “Rearrange”.', 'Déplacez une fenêtre, puis « Réorganiser ».')}</p>
      <div class="area" id="host"><div id="strip"></div></div>
    </div>`,
  css: `
    .panel { position: absolute; top: 0; left: 0; min-width: 0; }
    .panel:not([data-gos-ready]) { visibility: hidden }
    .panel:not([data-gos-visible]) { display: none }
    .panel[data-gos-collapsed] .body, .panel[data-gos-collapsed] .grip { display: none }
    .panel[data-gos-animate]:not([data-gos-dragging]):not([data-gos-resizing]) { transition: transform .24s }
    .panel { display: flex; flex-direction: column; border: 1px solid var(--border); border-radius: 12px; background: var(--card); box-shadow: 0 8px 24px rgb(0 0 0 / .18); }
    .panel:not([data-gos-visible]) { display: none }
    .panel .bar { display: flex; flex: none; gap: 6px; align-items: center; justify-content: space-between; min-height: 44px; padding: 0 0 0 14px; border-radius: 11px 11px 0 0; background: var(--muted); font-weight: 600; cursor: grab; user-select: none; -webkit-user-select: none; touch-action: none; }
    .panel[data-gos-pinned] .bar { cursor: default }
    .panel .body { flex: 1; min-height: 0; padding: 4px 14px; overflow: auto; font-size: 13px; }
    .panel .grip { align-self: flex-end; flex: none; width: 44px; height: 32px; border: 0; background: none; color: var(--muted-foreground); cursor: nwse-resize; touch-action: none; }
    .panel .grip::after { content: '◢' }
    .area { position: relative; height: 100%; border: 1px dashed var(--border); border-radius: 12px; }
    .btn { min-height: 44px; min-width: 44px; padding: 0 14px; margin: 0 6px 8px 0; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
    .btn:disabled { opacity: .45; cursor: default }
    .btn[aria-pressed="true"] { background: var(--primary); color: var(--primary-foreground) }
    .hint { margin: 0 0 8px; font-size: 13px; color: var(--muted-foreground) }
    .col { display: flex; flex-direction: column; height: 100% }
    .col .area { flex: 1; min-height: 0; height: auto }
    #strip { position: absolute; top: 0; right: 0; bottom: 0; width: 56px; background: var(--muted); border-radius: 0 12px 12px 0; }
    #strip[hidden] { display: none }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    const toolbarToggle = s.root.querySelector<HTMLButtonElement>('#toggle')!
    const arrangeButton = s.root.querySelector<HTMLButtonElement>('#arrange')!
    const strip = s.root.querySelector<HTMLElement>('#strip')!
    toolbarToggle.addEventListener('click', () => { strip.hidden = !strip.hidden })
    const markup = (id: string) => {
      const root = host.appendChild(document.createElement('section'))
      root.className = 'panel'
      root.innerHTML = `<header class="bar">${id}</header><div class="body"><p>…</p></div>`
      return { root, bar: root.querySelector<HTMLElement>('.bar')! }
    }
    return { host, toolbarToggle, arrangeButton, markup }
  },
  mastok: {
    height: 576,
    css: `
      #demo > div > button, #demo > div > nav button, #demo > div > div > nav button { min-height: 44px; min-width: 44px; padding: 0 14px; margin: 0 6px 8px 0; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
      #demo > div button:disabled { opacity: .45; cursor: default }
      #demo > div > p { margin: 0 0 8px; min-height: 20px; font-size: 13px }
      #demo > div > div[style] { border: 1px dashed var(--border); border-radius: 12px; }
    `,
    ambient: () => ({}),
  },
})
