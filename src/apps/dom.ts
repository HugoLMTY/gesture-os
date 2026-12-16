// The DOM side of the applications: a stage that gives each run its own element, and the box of an element.
// No style is written: the page hides `[data-gos-state="paused"]` in its CSS. Nothing happens at import time.
import type { AppBox, AppRole, Apps, AppRun } from './core.ts'

export interface AppStageOptions {
  /** The runs to show: `front` (default) or the role of some embeds. */
  role?: AppRole
  /** The window whose `ResizeObserver` and document are used. Default: the host's own. */
  window?: Window
}

const ZERO = (): AppBox => ({ width: 0, height: 0, landscape: false })
const size = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)

/**
 * The box of an element: its `getBoundingClientRect()` size, `landscape` when it is at least as wide as high. A missing or
 * unmeasurable element gives an empty box. Pass it to `createApps({ box: elementBox })`. Never throws.
 */
export function elementBox(_run: string, el: HTMLElement | null): AppBox {
  if (!el || typeof el.getBoundingClientRect !== 'function') return ZERO()
  try {
    const r = el.getBoundingClientRect()
    const width = size(r.width)
    const height = size(r.height)
    return { width, height, landscape: width >= height }
  } catch { return ZERO() }
}

type Observer = { observe(el: Element): void; unobserve(el: Element): void; disconnect(): void }

/**
 * Gives every run of the role (default `front`) that is not `suspended` a `div` child of `host`, marked
 * `data-gos-app="<run>"` and `data-gos-state="<state>"`, with `inert` unless it is `active`, and tells the core about it
 * (`apps.attach(run, el)`; `apps.attach(run, null)` when the child goes). The size of each child is watched and given to
 * `apps.resize(run)`, so a run's box is its own element's, never the window's. Children are appended once and never
 * reordered (an iframe or a canvas must not be moved). Returns the undo, which removes every child and detaches the runs.
 */
export function createAppStage(host: HTMLElement, apps: Apps<any>, o: AppStageOptions = {}): () => void {
  const role = o.role ?? 'front'
  const win = o.window ?? (host.ownerDocument?.defaultView as Window | null | undefined) ?? (globalThis as { window?: Window }).window
  const doc = host.ownerDocument ?? win?.document
  if (!doc || typeof doc.createElement !== 'function') return () => {}

  const children = new Map<string, HTMLElement>()
  const runOf = new Map<Element, string>()
  const RO = (win as { ResizeObserver?: new (cb: (entries: { target: Element }[]) => void) => Observer } | undefined)?.ResizeObserver
    ?? (globalThis as { ResizeObserver?: new (cb: (entries: { target: Element }[]) => void) => Observer }).ResizeObserver
  let observer: Observer | null = null
  if (typeof RO === 'function') {
    try {
      observer = new RO((entries) => {
        for (const e of entries) { const run = runOf.get(e.target); if (run !== undefined) apps.resize(run) }
      })
    } catch { observer = null }
  }

  const runsNow = (): AppRun[] => (role === 'front' ? apps.runs() : apps.embeds().filter((r) => r.role === role))

  const drop = (run: string, el: HTMLElement) => {
    children.delete(run)
    runOf.delete(el)
    try { observer?.unobserve(el) } catch { /* already gone */ }
    apps.attach(run, null)
    try { (el.parentNode ?? host).removeChild(el) } catch { /* already removed by the page */ }
  }

  const pass = () => {
    const want = runsNow().filter((r) => r.state !== 'suspended')
    const ids = new Set(want.map((r) => r.run))
    for (const [run, el] of [...children]) if (!ids.has(run)) drop(run, el)
    for (const r of want) {
      let el = children.get(r.run)
      const fresh = !el
      if (!el) {
        el = doc.createElement('div')
        el.setAttribute('data-gos-app', r.run)
        children.set(r.run, el)
        runOf.set(el, r.run)
      }
      el.setAttribute('data-gos-state', r.state)
      if (r.state === 'active') el.removeAttribute('inert')
      else el.setAttribute('inert', '')
      if (fresh) {
        host.appendChild(el)
        try { observer?.observe(el) } catch { /* not observable */ }
        apps.attach(r.run, el)
      }
    }
  }

  // A pass can change the core (attach mounts, mounting changes the state), which fires `runs` again: run the pass once more.
  let busy = false
  let again = false
  let dead = false
  const sync = () => {
    if (dead) return
    if (busy) { again = true; return }
    busy = true
    try { do { again = false; pass() } while (again && !dead) } finally { busy = false }
  }

  const off = apps.on('runs', sync)
  sync()
  return () => {
    if (dead) return
    dead = true
    off()
    for (const [run, el] of [...children]) drop(run, el)
    try { observer?.disconnect() } catch { /* nothing to release */ }
    observer = null
  }
}
