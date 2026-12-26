import type { LayoutPlace } from 'gesture-os/layout'
import { defineDemo } from '../define'

/**
 * The page around the application's window, played by the demo: what `ctx.place` of gesture-os/apps gives. A zone taken
 * out follows the pointer on the page; let go over the window, it goes back in.
 */
function fakePlace(windowEl: HTMLElement, frame: HTMLElement): LayoutPlace {
  let out = false
  const listeners = new Set<() => void>()
  const set = (value: boolean) => {
    out = value
    frame.hidden = !value
    for (const fn of listeners) fn()
  }
  return {
    get el() { return out ? frame : null },
    get out() { return out },
    can: () => !out,
    grab({ at, rect }) {
      const dx = at.x - rect.x
      const dy = at.y - rect.y
      const move = (e: PointerEvent) => {
        frame.style.left = `${Math.max(0, Math.min(e.clientX - dx, innerWidth - frame.offsetWidth))}px`
        frame.style.top = `${Math.max(0, Math.min(e.clientY - dy, innerHeight - frame.offsetHeight))}px`
      }
      const end = (e: PointerEvent) => {
        removeEventListener('pointermove', move)
        removeEventListener('pointerup', end)
        removeEventListener('pointercancel', end)
        const r = windowEl.getBoundingClientRect()
        const inside = e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom
        if (e.type === 'pointercancel' || inside) set(false)
      }
      addEventListener('pointermove', move)
      addEventListener('pointerup', end)
      addEventListener('pointercancel', end)
      frame.style.left = `${rect.x}px`
      frame.style.top = `${rect.y}px`
      set(true)
      return true
    },
    home() { set(false); return true },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn) },
  }
}

export default defineDemo({
  height: 440,
  html: (s) => `
    <p class="hint">${s.t('Drag the ⠿ handle out of the window: the bar goes onto the page.', 'Tirez la poignée ⠿ hors de la fenêtre : la barre passe sur la page.')}</p>
    <button type="button" class="btn" id="home">${s.t('Put it back', 'Remettre')}</button>
    <div class="host" id="host">
      <div id="zone"><button type="button" id="handle" aria-label="${s.t('Take the bar out', 'Sortir la barre')}">⠿</button><button type="button">Pen</button></div>
    </div>
    <div id="page" hidden></div>`,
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
    .host { height: 220px; margin-top: 8px; background: var(--muted); }
    #zone { display: flex; gap: 6px; padding: 6px; width: max-content; border: 1px solid var(--border); border-radius: 14px; background: var(--card); }
    #host > #zone { position: absolute; left: 8px; top: 8px; }
    #zone button { min-width: 44px; min-height: 44px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--foreground); }
    #zone [hidden] { display: none }
    #handle { cursor: grab; touch-action: none; }
    #page { position: fixed; z-index: 20; }
    #page[hidden] { display: none }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    const handle = s.root.querySelector<HTMLElement>('#handle')!
    const zoneEl = s.root.querySelector<HTMLElement>('#zone')!
    const place = fakePlace(host, s.root.querySelector<HTMLElement>('#page')!)
    s.root.querySelector<HTMLButtonElement>('#home')!.onclick = () => place.home()
    const placeFor = () => place
    return { host, handle, zoneEl, placeFor }
  },
})
