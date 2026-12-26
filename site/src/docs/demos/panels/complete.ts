import type { PanelStore, StoredLayouts } from 'gesture-os/panels'
import { defineDemo } from '../define'

// The page's server, played here: it keeps the layouts in memory and says what it was sent.
let tell: (text: string) => void = () => {}
const saved: Record<string, StoredLayouts> = {}
const server: PanelStore = {
  load: async (scope) => saved[scope] ?? {},
  save: async (scope, changed) => {
    saved[scope] = { ...saved[scope], ...changed }
    tell(`server.save(${scope}): ${Object.keys(changed).join(', ')}`)
    return 'saved'
  },
}

export default defineDemo({
  height: 520,
  html: '<div class="area" id="host"><div id="toolbar"></div></div>',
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
    #toolbar { position: absolute; top: 0; left: 0; right: 0; z-index: 100; display: flex; flex-wrap: wrap; justify-content: flex-end; padding: 8px 2px 0 8px; }
    #toolbar button { min-height: 44px; padding: 0 14px; margin: 0 6px 6px 0; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
    #toolbar button:disabled { opacity: .45; cursor: default }
    .panel .bar button { min-width: 44px; min-height: 44px; border: 0; background: none; color: inherit; font-size: 20px; cursor: pointer; }
  `,
  ambient: (s) => {
    tell = s.say
    const host = s.root.querySelector<HTMLElement>('#host')!
    const toolbar = s.root.querySelector<HTMLElement>('#toolbar')!
    return { host, toolbar, mapId: 'demo', server }
  },
  mastok: {
    height: 520,
    css: `
      #demo { padding: 0 }
      .toolbar { flex-wrap: wrap; justify-content: flex-end; max-width: 100%; padding: 8px }
      .toolbar button { min-height: 44px; padding: 0 14px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
      .toolbar button:disabled { opacity: .45; cursor: default }
    `,
    ambient: () => ({}),
    props: { mapId: 'demo', server },
    app: (_app, s) => { tell = s.say },
  },
})
