// The DOM side of the cursor crossing (experimental). My mouse feeds the model, and is captured with Pointer Lock while
// it is away; each guest gets an air pointer that acts on this page. Draws nothing. Only TRUSTED events count as my
// mouse: the guests' own events are synthetic, and must neither be sent on, nor muted, nor make my cursor leave.
import { createAirPointer } from '../air.ts'
import type { AirPointer, AirPointerOptions } from '../air.ts'
import type { Button } from '../types.ts'
import type { CrossingGuest, CursorCrossing, GuestEvent } from './crossing.ts'

export interface AttachCrossingOptions {
  window?: Window
  document?: Document
  /** The element that takes the Pointer Lock. Default `document.documentElement`. */
  lock?: Element
  /** Options of a guest's air pointer (`through`, `fallback`, `skip`…). `kind` is always 'mouse'. */
  air?: (guest: CrossingGuest) => AirPointerOptions | undefined
  /** A guest's wheel scrolls what is under it. Default true. */
  wheel?: boolean
  /** While my cursor is away, my own mouse events do not reach the page. Default true. */
  mute?: boolean
}
export interface CrossingBinding {
  /** The browser has Pointer Lock (without it nothing is sent; guests are still received). */
  readonly supported: boolean
  /** The mouse is captured now. */
  readonly locked: boolean
  /** The air pointer of a guest (by guest id), while it is here. */
  pointerOf(id: string): AirPointer | undefined
  destroy(): void
}

const BUTTONS: readonly Button[] = ['left', 'middle', 'right']   // by `MouseEvent.button`
const MUTED = ['mousedown', 'mouseup', 'mousemove', 'click', 'dblclick', 'auxclick', 'contextmenu'] as const
const CLICKS = ['mousedown', 'mouseup', 'click', 'auxclick', 'contextmenu']
const LINE_PX = 16
const SKIP = '[data-gos-no-air]'
const SCROLLS = /^(auto|scroll|overlay)$/

const stop = (e: any) => {
  e.stopImmediatePropagation?.()
  if (e.cancelable !== false) e.preventDefault?.()
}
const parentOf = (el: any): any => el.parentElement ?? (el.parentNode?.nodeType === 11 ? el.parentNode.host ?? null : null)

export function attachCursorCrossing(crossing: CursorCrossing, options: AttachCrossingOptions = {}): CrossingBinding {
  const win: any = options.window ?? (globalThis as { window?: unknown }).window
  const doc: any = options.document ?? (globalThis as { document?: unknown }).document
  const lock: any = options.lock ?? doc?.documentElement
  const root: any = doc?.documentElement
  const mute = options.mute !== false
  const supported = typeof lock?.requestPointerLock === 'function'
  const unsubs: (() => void)[] = []
  const pointers = new Map<string, { air: AirPointer; skip: string }>()
  let asked = false           // a lock request of mine is pending
  let held = false            // the lock is mine
  let swallow = false         // the rest of the click that unlocked the mouse
  let destroyed = false

  const listen = (target: any, type: string, fn: (e: any) => void, opts?: object) => {
    if (!target?.addEventListener) return () => {}
    target.addEventListener(type, fn, opts)
    const off = () => { target.removeEventListener(type, fn, opts) }
    unsubs.push(off)
    return off
  }
  const locked = () => held && doc?.pointerLockElement === lock
  const sending = () => crossing.state === 'asking' || crossing.state === 'away'
  const mine = (e: any) => e.isTrusted !== false
  const isMouse = (e: any) => mine(e) && e.pointerType === 'mouse'

  // ---- the lock ----
  const failed = () => { if (!destroyed) crossing.block() }
  const ask = () => {
    if (!supported || destroyed) return
    asked = true
    try {
      const r = lock.requestPointerLock()
      if (r && typeof r.then === 'function') r.then(() => {}, failed)
    } catch { asked = false; failed() }
  }
  const release = () => {
    try { if (doc?.pointerLockElement === lock) doc.exitPointerLock?.() } catch (err) { console.error(err) }
  }

  // ---- my wheel, only while captured: a listener that is not passive slows every scroll ----
  let wheelOff: (() => void) | null = null
  const onWheel = (e: any) => {
    if (!mine(e) || !locked()) return
    if (mute) stop(e)
    if (!sending()) return
    const k = e.deltaMode === 1 ? LINE_PX : e.deltaMode === 2 ? win?.innerHeight || 800 : 1
    crossing.wheel(e.deltaX * k, e.deltaY * k)
  }

  // ---- my mouse ----
  const hover = (e: any) => {
    if (!supported || doc?.pointerLockElement) return      // under a lock `clientX` does not move
    crossing.hover({ x: e.clientX, y: e.clientY }, { pressed: e.buttons !== 0 })
  }
  const onMove = (e: any) => {
    if (!mine(e)) return
    if (locked()) {
      if (e.pointerType === 'mouse' && sending()) crossing.move(e.movementX || 0, e.movementY || 0)
      if (mute && e.pointerType === 'mouse') stop(e)
      return
    }
    if (e.pointerType === 'mouse') hover(e)
  }
  const onDown = (e: any) => {
    if (!isMouse(e)) return
    swallow = false
    if (locked()) {
      const button = BUTTONS[e.button]
      if (button && sending()) crossing.down({ button, mods: { shift: !!e.shiftKey, ctrl: !!e.ctrlKey, alt: !!e.altKey, meta: !!e.metaKey } })
      if (mute) stop(e)
      return
    }
    if (crossing.state === 'blocked' && supported) {       // this click is the gesture the browser wanted
      swallow = true
      stop(e)
      ask()
      return
    }
    hover(e)
  }
  const onUp = (e: any) => {
    if (!isMouse(e)) return
    if (swallow) return stop(e)
    if (locked()) {
      if (sending()) crossing.up()
      if (mute) stop(e)
      return
    }
    hover(e)
  }
  const onOther = (e: any) => {
    // a click from the keyboard has no pointer: it is not my mouse
    if (!mine(e) || e.pointerId === -1 || e.pointerType === 'touch' || e.pointerType === 'pen') return
    if (swallow && CLICKS.includes(e.type)) {
      if (e.type === 'click' || e.type === 'auxclick') swallow = false
      return stop(e)
    }
    if (mute && locked()) stop(e)
  }
  const gone = (e: any) => { if (mine(e) && supported && e.target === root) crossing.hover(null) }
  const blurred = (e: any) => { if (mine(e) && supported && e.target === win) crossing.hover(null) }

  listen(win, 'pointermove', onMove, { capture: true })
  listen(win, 'pointerdown', onDown, { capture: true })
  listen(win, 'pointerup', onUp, { capture: true })
  for (const type of MUTED) listen(win, type, onOther, { capture: true })
  listen(win, 'blur', blurred, { capture: true })
  listen(root, 'pointerleave', gone)
  listen(root, 'mouseleave', gone)
  listen(doc, 'pointerlockchange', () => {
    if (doc.pointerLockElement === lock) {
      if (!asked && !held) return                         // the app's own lock on the same element
      asked = false
      held = true
      wheelOff ??= listen(win, 'wheel', onWheel, { capture: true, passive: false })
      if (crossing.state === 'ready' || crossing.state === 'blocked') { if (!crossing.start()) release() }
      else if (!sending()) release()                      // granted too late: the cursor moved away meanwhile
    } else if (held) {
      held = false
      wheelOff?.(); wheelOff = null
      if (sending()) crossing.back()                      // Escape, another window…
    }
  })
  listen(doc, 'pointerlockerror', () => { if (asked) { asked = false; failed() } })
  unsubs.push(crossing.on('ready', () => ask()))
  unsubs.push(crossing.on('end', () => { if (held) release() }))

  // ---- the guests ----
  const enter = (g: CrossingGuest) => {
    let extra: AirPointerOptions | undefined
    try { extra = options.air?.(g) } catch (err) { console.error(err) }
    pointers.get(g.id)?.air.destroy()
    const air = createAirPointer({ ...extra, kind: 'mouse', window: win, document: extra?.document ?? doc })
    pointers.set(g.id, { air, skip: extra?.skip ?? SKIP })
    air.move(g.x, g.y)
  }
  const leave = (id: string) => {
    const p = pointers.get(id)
    if (!p) return
    pointers.delete(id)
    p.air.leave()
    p.air.destroy()
  }

  const under = (x: number, y: number, skip: string): any => {
    let el = doc?.elementFromPoint?.(x, y) ?? null
    for (let depth = 0; el?.shadowRoot?.elementFromPoint && depth < 20; depth++) {
      const inner = el.shadowRoot.elementFromPoint(x, y)
      if (!inner || inner === el) break
      el = inner
    }
    return el && !el.closest?.(skip) ? el : null
  }
  /** Scrolls the nearest ancestor that can go that way, else the window. */
  const scrollFrom = (from: any, dx: number, dy: number) => {
    const find = (axis: 'x' | 'y', d: number): any => {
      for (let el = from; el && el !== root; el = parentOf(el)) {
        const style = win?.getComputedStyle?.(el)
        if (!style || !SCROLLS.test(axis === 'x' ? style.overflowX : style.overflowY)) continue
        const at = axis === 'x' ? el.scrollLeft : el.scrollTop
        const room = axis === 'x' ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight
        // a right-to-left scroller counts from 0 down to -room
        const rtl = axis === 'x' && style.direction === 'rtl'
        const lo = rtl ? -room : 0, hi = rtl ? 0 : room
        if (room > 0 && (d < 0 ? at > lo + 0.5 : at < hi - 0.5)) return el
      }
      return null
    }
    const x = dx ? find('x', dx) : null
    const y = dy ? find('y', dy) : null
    const by = (to: any, left: number, top: number) => {
      if (!left && !top) return
      if (to.scrollBy) to.scrollBy({ left, top, behavior: 'instant' })
      else { to.scrollLeft += left; to.scrollTop += top }
    }
    if (x) by(x, dx, x === y ? dy : 0)
    if (y && y !== x) by(y, 0, dy)
    if (win?.scrollBy) by(win, x ? 0 : dx, y ? 0 : dy)
  }
  const wheel = (g: CrossingGuest, dx: number, dy: number) => {
    const p = pointers.get(g.id)
    if (!p) return
    const el = under(g.x, g.y, p.skip)
    if (!el) return
    const Ctor = win?.WheelEvent ?? (globalThis as { WheelEvent?: unknown }).WheelEvent
    if (Ctor) {
      const ev = new Ctor('wheel', { bubbles: true, cancelable: true, composed: true, clientX: g.x, clientY: g.y, deltaX: dx, deltaY: dy, deltaMode: 0, view: win })
      if (el.dispatchEvent(ev) === false || ev.defaultPrevented) return
    }
    scrollFrom(el, dx, dy)
  }

  const onGuest = (e: GuestEvent) => {
    if (e.type === 'enter') return enter(e.guest)
    if (e.type === 'leave') return leave(e.guest.id)
    if (e.type === 'wheel') { if (options.wheel !== false) wheel(e.guest, e.dx, e.dy); return }
    const air = pointers.get(e.guest.id)?.air
    if (!air) return
    if (e.type === 'move') air.move(e.guest.x, e.guest.y)
    else if (e.type === 'down') air.down({ button: e.button, mods: e.mods })
    else air.up()
  }
  unsubs.push(crossing.on('guest', onGuest))
  for (const g of crossing.guests()) enter(g)              // attached after they came

  const destroy = () => {
    if (destroyed) return
    destroyed = true
    for (const off of unsubs.splice(0)) { try { off() } catch (err) { console.error(err) } }
    for (const id of [...pointers.keys()]) leave(id)
    if (held) release()
    held = false
    asked = false
  }
  unsubs.push(crossing.on('destroy', destroy))

  return {
    get supported() { return supported },
    get locked() { return locked() },
    pointerOf: (id) => pointers.get(id)?.air,
    destroy,
  }
}
