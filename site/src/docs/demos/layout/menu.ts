import { defineDemo } from '../define'

export default defineDemo({
  height: 400,
  html: (s) => `
    <div class="host" id="host">
      <p class="hint">${s.t('Right-click (or hold a finger) on the beam, then somewhere else. “Delete” asks to be pressed twice.', 'Clic droit (ou appui long) sur la poutre, puis ailleurs. « Delete » demande un second appui.')}</p>
      <div class="piece" data-gos-target="piece" data-gos-id="p1">${s.t('Beam', 'Poutre')}</div>
    </div>
    <div id="menu" hidden></div>`,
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
    #host { user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    .piece { position: absolute; left: 24px; top: 130px; width: 180px; height: 56px; display: grid; place-items: center; border-radius: 8px; background: var(--muted); border: 1px solid var(--border); }
    #menu { position: fixed; z-index: 50; display: flex; flex-direction: column; min-width: 160px; padding: 6px; border: 1px solid var(--border); border-radius: 12px; background: var(--card); box-shadow: 0 12px 32px rgb(0 0 0 / .25); }
    #menu[hidden] { display: none }
    #menu strong { padding: 4px 10px; font-size: 12px; color: var(--muted-foreground) }
    #menu button { min-height: 44px; padding: 0 12px; border: 0; border-radius: 8px; background: none; color: inherit; text-align: left; cursor: pointer; }
    #menu button:hover { background: var(--muted) }
    #menu hr { width: 100%; border: 0; border-top: 1px solid var(--border) }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    const menuEl = s.root.querySelector<HTMLElement>('#menu')!
    return { host, menuEl }
  },
  mastok: {
    height: 352,
    css: `
      #demo > div > div[style] { border: 1px dashed var(--border); border-radius: 12px; }
      .hint { margin: 0 0 8px; font-size: 13px; color: var(--muted-foreground) }
      #demo > div > div[style] { display: grid; place-items: center; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    `,
    ambient: () => ({}),
  },
})
