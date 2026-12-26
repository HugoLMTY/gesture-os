import type { AppContext } from 'gesture-os/apps'
import type { PanelPlace } from 'gesture-os/panels'
import { defineDemo, type DemoStage } from '../define'

/**
 * The page around the application's window, played by the demo: what `gesture-os/apps` and a page give as `ctx.place`.
 * A panel pulled out of its window follows the pointer on the page; dropped over the window, it goes back in.
 */
function fakePlace(windowOf: () => Element | null): PanelPlace {
  let out = false
  const listeners = new Set<() => void>()
  const frame = document.body.appendChild(document.createElement('div'))
  frame.className = 'out-frame'
  frame.hidden = true
  const set = (value: boolean) => {
    out = value
    frame.hidden = !value
    for (const fn of listeners) fn()
  }
  let dx = 0
  let dy = 0
  const move = (p: { x: number; y: number }) => {
    frame.style.left = `${Math.max(0, Math.min(p.x - dx, innerWidth - frame.offsetWidth))}px`
    frame.style.top = `${Math.max(0, Math.min(p.y - dy, innerHeight - 44))}px`
  }
  const overWindow = (p: { x: number; y: number }) => {
    const r = windowOf()?.getBoundingClientRect()
    return !!r && p.x > r.left && p.x < r.right && p.y > r.top && p.y < r.bottom
  }
  // Already out, it is dragged by its bar here: the page's part.
  frame.addEventListener('pointerdown', (e) => {
    const target = e.target as Element
    if (!target.closest('[data-gos-handle]') || target.closest('button')) return
    e.preventDefault()
    const r = frame.getBoundingClientRect()
    dx = e.clientX - r.left
    dy = e.clientY - r.top
    const follow = (ev: PointerEvent) => move({ x: ev.clientX, y: ev.clientY })
    const end = (ev: PointerEvent) => {
      removeEventListener('pointermove', follow)
      removeEventListener('pointerup', end)
      if (overWindow({ x: ev.clientX, y: ev.clientY })) set(false)
    }
    addEventListener('pointermove', follow)
    addEventListener('pointerup', end)
  })
  let last = { x: 0, y: 0 }
  return {
    zone: 'panel:inspector',
    get el() { return out ? frame : null },
    get out() { return out },
    can: () => true,
    grab({ at, rect }) {
      dx = at.x - rect.x
      dy = at.y - rect.y
      frame.style.width = `${rect.width}px`
      frame.hidden = false
      move(at)
      last = at
      set(true)
      return {
        move: (p) => { last = p; move(p) },
        drop: () => { if (overWindow(last)) set(false); return true },
        cancel: () => set(false),
      }
    },
    home() { set(false); return true },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn) },
  }
}

const hint = (s: DemoStage) =>
  s.t('Drag the title bar past an edge of the window: the panel goes onto the page. “Put it back” brings it home.',
    'Tirez la barre de titre au-delà d’un bord de la fenêtre : le panneau passe sur la page. « Remettre » le ramène.')

let place: PanelPlace

export default defineDemo({
  height: 560,
  html: (s) => `
    <p class="hint">${hint(s)}</p>
    <button type="button" class="btn" id="dock" hidden>${s.t('Put it back', 'Remettre')}</button>
    <div class="area window">
      <div id="inspector" class="panel">
        <div class="bar">${s.t('Inspector', 'Inspecteur')}</div>
        <div class="body"><p>${s.t('Width: 220 px', 'Largeur : 220 px')}</p></div>
        <button type="button" class="grip" aria-label="${s.t('Resize', 'Redimensionner')}"></button>
      </div>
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
    .window { height: 260px; background: var(--muted); }
    .out-frame { position: fixed; z-index: 500; }
    .out-frame[hidden] { display: none }
    .out-frame > .panel, .out-frame .m-float { position: relative }
  `,
  ambient: (s) => {
    const window = s.root.querySelector('.window')
    place = fakePlace(() => window)
    const ctx = { place: () => place } as unknown as AppContext
    const root = s.root.querySelector<HTMLElement>('#inspector')!
    const bar = root.querySelector<HTMLElement>('.bar')!
    const grip = root.querySelector<HTMLButtonElement>('.grip')!
    const dockButton = s.root.querySelector<HTMLButtonElement>('#dock')!
    return { ctx, root, bar, grip, dockButton }
  },
  mastok: {
    height: 760,
    css: `
      #demo > div > button, #demo > div > nav button, #demo > div > div > nav button { min-height: 44px; min-width: 44px; padding: 0 14px; margin: 0 6px 8px 0; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
      #demo > div button:disabled { opacity: .45; cursor: default }
      #demo > div > p { margin: 0 0 8px; min-height: 20px; font-size: 13px }
      #demo > div > div[style] { border: 1px dashed var(--border); border-radius: 12px; }
      #demo > div > div[style] { background: var(--muted) }
    `,
    ambient: () => ({}),
    props: { ctx: { place: () => place } },
    app: (_app, s) => {
      place = fakePlace(() => s.root.querySelector('#demo > div > div[style]'))
      const p = s.root.appendChild(document.createElement('p'))
      p.className = 'hint'
      p.textContent = hint(s)
    },
  },
})
