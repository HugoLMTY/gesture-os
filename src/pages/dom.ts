// The DOM side of the pages: a pointer drag on an element that moves the track (attachPager). No styles are written
// but `touch-action`; the app draws the track from `pages.drag` and `pages.current`.
import type { Pages } from './core.ts'

export interface PagerOptions {
  /** Direction of the track. Default `x`. */
  axis?: 'x' | 'y'
  /** A selector: a drag starts only from inside an element that matches it. Default: from anywhere. */
  grab?: string
  /** More selectors (besides the built-in list) where a drag never starts. */
  noGrab?: string
  /** Length of one page along the axis in px. Default: the element's `clientWidth` / `clientHeight`. */
  size?: () => number
  window?: Window
}

/** Where a drag never starts: the controls keep their own gestures. */
export const PAGER_NO_DRAG = 'button, a, input, select, textarea, label, canvas, [role="slider"], [role="switch"], [data-gos-no-drag]'
const CLICK_GUARD_MS = 350
const VELOCITY_WINDOW_MS = 100

const closest = (t: unknown, sel: string): Element | null => {
  const e = t as Element | null
  if (!e || typeof e.closest !== 'function') return null
  try { return e.closest(sel) } catch { return null }
}

/** An element between the target and the pager that scrolls along either axis (it keeps its own gesture). */
function scrolls(target: unknown, el: HTMLElement, win: Window | undefined): boolean {
  const style = win?.getComputedStyle
  if (typeof style !== 'function') return false
  for (let p = target as HTMLElement | null; p; p = p.parentElement) {
    if (typeof p.nodeType === 'number' && p.nodeType !== 1) continue
    let cs: CSSStyleDeclaration
    try { cs = style.call(win, p) } catch { return false }
    const y = (cs.overflowY === 'auto' || cs.overflowY === 'scroll') && p.scrollHeight > p.clientHeight
    const x = (cs.overflowX === 'auto' || cs.overflowX === 'scroll') && p.scrollWidth > p.clientWidth
    if (x || y) return true
    if (p === el) break
  }
  return false
}

/** Pointer drags on `el` move the pages' track (`pages.beginDrag` / `dragTo` / `endDrag`). A drag starts after
 *  `config.dragPx` along the axis, is given up when the other axis dominates, never starts from a control or a scrolling element,
 *  captures the pointer and swallows the click that follows it. Returns the detach function. */
export function attachPager(el: HTMLElement, pages: Pages, o: PagerOptions = {}): () => void {
  const axis = o.axis ?? 'x'
  const win = o.window ?? (globalThis as { window?: Window }).window
  const blocked = o.noGrab ? `${PAGER_NO_DRAG}, ${o.noGrab}` : PAGER_NO_DRAG
  const lengthOf = () => {
    const v = o.size ? o.size() : axis === 'x' ? el.clientWidth : el.clientHeight
    return Number.isFinite(v) && v > 0 ? v : 1
  }

  let session: {
    id: number
    x: number; y: number                  // where the pointer is the origin of the offset
    active: boolean
    samples: { t: number; pos: number }[]
    size: number
    stop: () => void
  } | null = null
  let guardOff: (() => void) | null = null

  const stamp = (ev: PointerEvent) => (typeof ev.timeStamp === 'number' && ev.timeStamp > 0 ? ev.timeStamp : (win?.performance ?? performance).now())

  const guardClick = () => {
    guardOff?.()
    if (!win) return
    const onClick = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); off() }
    const timer = setTimeout(() => off(), CLICK_GUARD_MS)
    const off = () => {
      clearTimeout(timer)
      win.removeEventListener('click', onClick, true)
      if (guardOff === off) guardOff = null
    }
    win.addEventListener('click', onClick, true)
    guardOff = off
  }

  const onDown = (ev: PointerEvent) => {
    if (session || !win) return
    if (ev.button !== 0 || ev.isPrimary === false) return
    if (closest(ev.target, blocked)) return
    if (o.grab) {
      const hit = closest(ev.target, o.grab)
      if (!hit || !(hit === el || el.contains(hit))) return
    }
    if (scrolls(ev.target, el, win)) return
    pages.touch()
    const s = {
      id: ev.pointerId, x: ev.clientX, y: ev.clientY, active: false,
      samples: [] as { t: number; pos: number }[], size: lengthOf(), stop: () => undefined as void,
    }
    session = s

    const pos = (ev: PointerEvent) => (axis === 'x' ? ev.clientX - s.x : ev.clientY - s.y)
    const onMove = (m: PointerEvent) => {
      if (m.pointerId !== s.id) return
      const dx = m.clientX - s.x
      const dy = m.clientY - s.y
      const along = axis === 'x' ? dx : dy
      const across = axis === 'x' ? dy : dx
      if (!s.active) {
        const px = pages.config.dragPx
        if (Math.abs(across) >= px && Math.abs(across) > Math.abs(along)) { end(true); return }   // the other axis dominates: not ours
        if (Math.abs(along) < px || Math.abs(along) < Math.abs(across)) return
        s.active = true
        s.x = m.clientX
        s.y = m.clientY
        s.size = lengthOf()
        try { el.setPointerCapture?.(m.pointerId) } catch { /* not capturable: the window still follows it */ }
        pages.beginDrag()
      }
      const p = pos(m)
      s.samples.push({ t: stamp(m), pos: p })
      while (s.samples.length > 1 && s.samples[s.samples.length - 1]!.t - s.samples[0]!.t > VELOCITY_WINDOW_MS) s.samples.shift()
      pages.dragTo(-p / s.size)   // dragging towards the start of the axis shows the next page
    }
    const onUp = (u: PointerEvent) => { if (u.pointerId === s.id) end(false, u) }
    const onCancel = (c: PointerEvent) => { if (c.pointerId === s.id) end(true) }
    const onBlur = () => end(true)
    win.addEventListener('pointermove', onMove)
    win.addEventListener('pointerup', onUp)
    win.addEventListener('pointercancel', onCancel)
    win.addEventListener('blur', onBlur)
    s.stop = () => {
      win.removeEventListener('pointermove', onMove)
      win.removeEventListener('pointerup', onUp)
      win.removeEventListener('pointercancel', onCancel)
      win.removeEventListener('blur', onBlur)
    }
  }

  /** Ends the session; after a real drag that was not cancelled the click that follows is swallowed. */
  function end(cancel: boolean, up?: PointerEvent) {
    const s = session
    if (!s) return
    session = null
    s.stop()
    try { el.releasePointerCapture?.(s.id) } catch { /* already released */ }
    if (!s.active) return
    let velocity = 0
    if (!cancel && up && s.samples.length > 1) {
      const a = s.samples[0]!
      const b = s.samples[s.samples.length - 1]!
      if (b.t > a.t) velocity = (-(b.pos - a.pos) / s.size) / ((b.t - a.t) / 1000)   // pages per second, positive towards the next
    }
    pages.endDrag({ velocity, cancel })
    if (!cancel) guardClick()
  }

  const touchAction = el.style?.touchAction
  if (el.style) el.style.touchAction = axis === 'x' ? 'pan-y' : 'pan-x'
  el.addEventListener('pointerdown', onDown)
  return () => {
    el.removeEventListener('pointerdown', onDown)
    end(true)
    guardOff?.()
    if (el.style) el.style.touchAction = touchAction ?? ''
  }
}
