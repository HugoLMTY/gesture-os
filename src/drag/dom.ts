// DOM controller of the drag-and-drop layer: createDrag wires the sources and drop targets of a container to a Gestures
// instance (the `press` machine decides when a drag starts, so the priority between gestures and virtual pointers apply),
// and draws the ghost, the state attributes and the scrolling at the edge. The logic is in core.ts.
// Nothing here touches the DOM at import time.
import { attach } from '../dom.ts'
import { releasePointer } from '../air.ts'
import { DEFAULT_PRESS } from '../config.ts'
import { createGestures, type Gestures } from '../gestures.ts'
import type { GestureEvent, PointerKind } from '../types.ts'
import { createDragCore, dragScrollDelta, ghostOrigin, type DragCancelReason } from './core.ts'

// ---------------------------------------------------------------------------------------------------------------------
// Public types

/** What every callback receives: the dragged source, its data and where the pointer is. */
export interface DragInfo {
  source: HTMLElement
  /** `options.data(source)`, read once at the start (default: a copy of the source's `dataset`). */
  data: unknown
  /** Everything dragged: `source` first, then the others in the order they were added (`multiple`). */
  sources: HTMLElement[]
  /** `items[i]` is `options.data(sources[i])`, read once when it joined. */
  items: unknown[]
  /** Pointer position (client px). */
  x: number
  y: number
  pointer: PointerKind
}
export interface DragOverInfo extends DragInfo {
  /** The target under the pointer, `null` over none. */
  target: HTMLElement | null
  /** The target accepts the source (false over none). */
  accepted: boolean
}
export interface DragTargetInfo extends DragInfo { target: HTMLElement }
export interface DragAddInfo extends DragInfo { added: HTMLElement }
export interface DragRemoveInfo extends DragInfo { removed: HTMLElement }
export interface DragCancelInfo extends DragInfo {
  reason: DragCancelReason
  /** The target the pointer was over when it ended (`refused`), else `null`. */
  target: HTMLElement | null
}
export interface DragHoldInfo { source: HTMLElement; progress: number; phase: 'start' | 'move' | 'end' }

export interface DragOptions {
  /** Selector of the elements that can be dragged. Default `[data-gos-drag]`. */
  source?: string
  /** Selector of the elements that take a drop. Default `[data-gos-drop]`. */
  target?: string
  /** The payload of a source, read once when its drag starts. Default: `{ ...el.dataset }`. */
  data?: (source: HTMLElement) => unknown
  /** May `source` be dropped on `target`? Evaluated at the start for every target of the page, and for each target that appears; a throw is a refusal. */
  accept?: (source: HTMLElement, target: HTMLElement) => boolean
  /**
   * While a finger (or a pen) holds a source, a tap of another finger on a source adds it to the drag, a tap on an added
   * one removes it. A function says whether `candidate` may join the held `source` (a throw is a refusal). Default false.
   */
  multiple?: boolean | ((source: HTMLElement, candidate: HTMLElement) => boolean)
  /** A finger (or a pen) must stay still this long on a source before it follows. Default 400. A mouse needs no hold. */
  holdMs?: number
  /** A mouse moves this far before the drag starts (px). Default 6. With a shared `gestures` it is the instance's `tapPx` instead. */
  startPx?: number
  /** A finger that moves more than this before the hold is a scroll, not a drag (px). Default 8. */
  holdCancelPx?: number
  /** The floating copy under the pointer: `'clone'` (default), your own element, or `false` for none. */
  ghost?: 'clone' | ((source: HTMLElement) => HTMLElement) | false
  /** Scale of the `'clone'` ghost. Default 0.6. */
  ghostScale?: number
  /** Scrolling when the pointer is near the edge of the scroller under it (else of the window): `zone` px from the edge, `speed` px per frame at the edge. `false`: none. Default `{ zone: 60, speed: 18 }`. */
  scroll?: { zone?: number; speed?: number } | false
  /** Hovering an accepting target this long calls `onOpen` once (a folder to open). `null`: never. Default 800. */
  openDelayMs?: number | null
  /** The click the browser sends after a drag is swallowed for this long (ms). Default 350. */
  clickGuardMs?: number
  /** Lock text selection and show the `grabbing` cursor on `<body>` while a drag runs. Default true. */
  lockBody?: boolean
  /** Share the app's Gestures instance (its press config is then used as is, a virtual pointer feeds it too). Default: a private one. */
  gestures?: Gestures
  /** Attach `root` to the Gestures instance (pointer events, Escape, blur). Default true; false when something else already feeds it. */
  attach?: boolean
  /** Priority of the handlers on the Gestures instance. Default 10. */
  priority?: number
  window?: Window
  /** One-shot next-frame scheduler returning a cancel function. Default: requestAnimationFrame, else a 16 ms timeout. */
  frame?: (cb: () => void) => () => void
  now?: () => number
  setTimeout?: (fn: () => void, ms: number) => unknown
  clearTimeout?: (handle: any) => void
  onStart?: (e: DragInfo) => void
  /** A source joined the drag (`multiple`). */
  onAdd?: (e: DragAddInfo) => void
  /** An added source left the drag. */
  onRemove?: (e: DragRemoveInfo) => void
  /** The target under the pointer changed (`target: null`: over none). */
  onOver?: (e: DragOverInfo) => void
  /** The pointer stayed on an accepting target for `openDelayMs`. The drag goes on. */
  onOpen?: (e: DragTargetInfo) => void
  onDrop?: (e: DragTargetInfo) => void
  onCancel?: (e: DragCancelInfo) => void
  /** A finger waits on a source for its hold: `progress` goes 0..1 (a ring can follow it). Registering for it makes the Gestures instance tick. */
  onHoldProgress?: (e: DragHoldInfo) => void
}

export interface DragState {
  phase: 'idle' | 'pending' | 'dragging'
  source: HTMLElement | null
  /** Everything dragged, `source` first. Empty when idle. */
  sources: HTMLElement[]
  over: HTMLElement | null
  /** `over` accepts every source. */
  accepted: boolean
}

export interface Drag {
  /** Cancels the drag in progress (reason `api`): no drop. */
  cancel(): void
  /** A drag ended a moment ago: the click that follows it is swallowed; this says so for what is not a click. */
  recentlyDragged(): boolean
  readonly state: DragState
  destroy(): void
}

// ---------------------------------------------------------------------------------------------------------------------
// Implementation

const NO_DRAG_SELECTOR = 'button, a, input, select, textarea, [data-gos-no-drag]'
const GHOST_OPACITY = '0.75'
const FADE_IN_MS = 120
const FADE_OUT_MS = 120
const RETURN_MS = 200
let uid = 0

const defaultFrame = (cb: () => void): (() => void) => {
  const g = globalThis as { requestAnimationFrame?: (f: () => void) => number; cancelAnimationFrame?: (h: number) => void }
  if (typeof g.requestAnimationFrame === 'function') {
    const h = g.requestAnimationFrame(cb)
    return () => g.cancelAnimationFrame?.(h)
  }
  const h = setTimeout(cb, 16)
  return () => clearTimeout(h)
}

interface Ghost {
  el: HTMLElement
  /** Whether this ghost is scaled (a clone) or is the app's own element. */
  scale: number
  grab: { x: number; y: number }
}

interface Cur {
  src: HTMLElement
  pointerId: number
  kind: PointerKind
  x: number
  y: number
  /** Where the pointer took the source, from its top left. */
  grab: { x: number; y: number }
  lifted: boolean
  data: unknown
  sources: HTMLElement[]
  items: unknown[]
  /** Extra fingers may add sources: `multiple`, held by a real finger or pen. */
  multi: boolean
  ghost: Ghost | null
  frameCancel: (() => void) | null
  undo: (() => void)[]
  reduced: boolean
  dirty: boolean
}

export function createDrag(root: HTMLElement, options: DragOptions = {}): Drag {
  const win = options.window ?? (globalThis as { window?: Window }).window
  const doc: Document | undefined = root.ownerDocument ?? win?.document
  const frame = options.frame ?? defaultFrame
  const setT = options.setTimeout ?? ((fn: () => void, ms: number) => setTimeout(fn, ms))
  const clearT = options.clearTimeout ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>))
  const sourceSel = options.source ?? '[data-gos-drag]'
  const targetSel = options.target ?? '[data-gos-drop]'
  const holdMs = options.holdMs ?? 400
  const startPx = options.startPx ?? 6
  const holdCancelPx = options.holdCancelPx ?? 8
  const multiple = options.multiple ?? false
  const ghostOpt = options.ghost ?? 'clone'
  const ghostScale = options.ghostScale ?? 0.6
  const scrollOpt = options.scroll === false ? null : { zone: options.scroll?.zone ?? 60, speed: options.scroll?.speed ?? 18 }
  const guardMs = options.clickGuardMs ?? 350
  const lockBody = options.lockBody ?? true
  const priority = options.priority ?? 10
  const OWNER = `__gosDrag${++uid}`

  const core = createDragCore<HTMLElement, HTMLElement>({
    ...(options.accept ? { accept: options.accept } : {}),
    ...(options.openDelayMs !== undefined ? { openDelayMs: options.openDelayMs } : {}),
    setTimer: setT, clearTimer: clearT,
  })
  const ownGestures = options.gestures === undefined
  const g: Gestures = options.gestures ?? createGestures({
    // The mouse starts a drag past `startPx`; after a hold any move of the finger is the drag.
    config: { ...DEFAULT_PRESS, tapPx: startPx, holdDragPx: 0 },
    ...(options.now ? { now: options.now } : {}),
    ...(options.setTimeout ? { setTimer: options.setTimeout } : {}),
    ...(options.clearTimeout ? { clearTimer: options.clearTimeout } : {}),
  })

  let cur: Cur | null = null
  let destroyed = false
  let lastEnd = -Infinity
  let guardOff: (() => void) | null = null
  const fading = new Set<{ el: HTMLElement; timer: unknown }>()
  const now = options.now ?? (() => performance.now())

  const call = <T>(fn: ((e: T) => void) | undefined, e: T) => {
    if (!fn) return
    try { fn(e) } catch (err) { console.error(err) }
  }
  const info = (c: Cur): DragInfo =>
    ({ source: c.src, data: c.data, sources: [...c.sources], items: [...c.items], x: c.x, y: c.y, pointer: c.kind })
  const readData = (el: HTMLElement): unknown => {
    try { return options.data ? options.data(el) : { ...el.dataset } } catch (err) { console.error(err); return null }
  }
  const vibrate = (c: Cur) => {
    if (c.kind !== 'mouse') { try { win?.navigator?.vibrate?.(15) } catch { /* no haptics */ } }
  }

  // ---- finding things

  const isEl = (v: unknown): v is HTMLElement => !!v && typeof (v as HTMLElement).closest === 'function'

  /** The source a press on `target` would drag: the nearest source inside `root`, unless the press is on a control of its own or outside a handle. */
  const sourceOf = (target: unknown): HTMLElement | null => {
    if (!isEl(target)) return null
    const el = target.closest(sourceSel) as HTMLElement | null
    if (!el || !root.contains(el)) return null
    const hit = target.closest(NO_DRAG_SELECTOR)
    if (hit && hit !== el && el.contains(hit)) return null
    if (!el.hasAttribute('data-gos-handle')) {
      const handles = Array.from(el.querySelectorAll('[data-gos-handle]'))
      if (handles.length > 0 && !handles.some((h) => h === target || h.contains(target))) return null
    }
    return el
  }
  const targetAt = (x: number, y: number): HTMLElement | null => {
    const el = doc?.elementFromPoint(x, y)
    return isEl(el) ? (el.closest(targetSel) as HTMLElement | null) : null
  }
  const allTargets = (): HTMLElement[] =>
    doc ? (Array.from(doc.querySelectorAll(targetSel)) as HTMLElement[]).filter((t) => !t.closest('[data-gos-ghost]')) : []

  // ---- attributes (written for the length of a drag, always removed)

  const setAttr = (el: Element, name: string, value: string | null) => {
    if (value === null) el.removeAttribute(name)
    else el.setAttribute(name, value)
  }

  // ---- ghost

  const placeGhost = (c: Cur) => {
    const gh = c.ghost
    if (!gh) return
    const o = ghostOrigin({ x: c.x, y: c.y }, gh.grab, gh.scale)
    gh.el.style.transform = `translate(${o.x}px, ${o.y}px) scale(${gh.scale})`
  }
  const makeGhost = (c: Cur): Ghost | null => {
    if (ghostOpt === false || !doc) return null
    const r = c.src.getBoundingClientRect()
    let el: HTMLElement
    let scale = 1
    if (ghostOpt === 'clone') {
      el = c.src.cloneNode(true) as HTMLElement
      el.removeAttribute('id'); el.removeAttribute('tabindex')
      for (const d of Array.from(el.querySelectorAll('[id]'))) d.removeAttribute('id')
      scale = ghostScale
    } else {
      el = ghostOpt(c.src)
    }
    el.setAttribute('aria-hidden', 'true')
    el.setAttribute('data-gos-ghost', '')
    el.removeAttribute('data-gos-count')
    Object.assign(el.style, {
      position: 'fixed', left: '0', top: '0', margin: '0', zIndex: '10000', pointerEvents: 'none',
      transformOrigin: '0 0', transition: 'none', opacity: '0', willChange: 'transform, opacity',
    })
    if (ghostOpt === 'clone') el.style.width = `${r.width}px`
    doc.body.appendChild(el)
    const gh: Ghost = { el, scale, grab: c.grab }
    c.ghost = gh
    placeGhost(c)
    // A ghost never pops in: it fades in from where the source was taken.
    void el.getBoundingClientRect()
    el.style.transition = `opacity ${FADE_IN_MS}ms ease-out`
    el.style.opacity = GHOST_OPACITY
    return gh
  }
  const removeGhostNow = (el: HTMLElement) => { el.remove() }
  /** Lets the ghost go: on a drop it fades where it is; on a cancel it travels back to the source and fades (no travel with reduced motion). */
  const releaseGhost = (c: Cur, cancelled: boolean) => {
    const gh = c.ghost
    c.ghost = null
    if (!gh) return
    const el = gh.el
    let ms = FADE_OUT_MS
    if (cancelled && !c.reduced && c.src.isConnected !== false) {
      const r = c.src.getBoundingClientRect()
      if (r.width > 0 || r.height > 0) {
        ms = RETURN_MS
        el.style.transition = `transform ${ms}ms cubic-bezier(.2,.8,.2,1), opacity ${ms}ms ease-in`
        el.style.transform = `translate(${r.left}px, ${r.top}px) scale(1)`
      }
    }
    if (ms === FADE_OUT_MS) el.style.transition = `opacity ${ms}ms ease-in`
    el.style.opacity = '0'
    const entry: { el: HTMLElement; timer: unknown } = { el, timer: null }
    entry.timer = setT(() => { fading.delete(entry); removeGhostNow(el) }, ms + 30)
    fading.add(entry)
  }

  // ---- hover marks

  const markOver = (prev: HTMLElement | null, next: HTMLElement | null) => {
    if (prev && prev !== next) prev.removeAttribute('data-gos-over')
    if (next) next.setAttribute('data-gos-over', '')
  }
  const markRefused = (targets: Iterable<HTMLElement>) => {
    for (const t of targets) setAttr(t, 'data-gos-refused', core.accepts(t) ? null : '')
  }
  let lastOver: HTMLElement | null = null
  core.on((e) => {
    const c = cur
    if (!c) return
    if (e.type === 'start') call(options.onStart, info(c))
    else if (e.type === 'over') {
      markOver(lastOver, e.target)
      lastOver = e.target
      call(options.onOver, { ...info(c), target: e.target, accepted: e.accepted })
    } else if (e.type === 'open') call(options.onOpen, { ...info(c), target: e.target })
  })

  // ---- scrolling at the edge

  const styleOf = (el: Element) => win?.getComputedStyle?.(el)
  const scrollable = (el: HTMLElement): boolean => {
    const st = styleOf(el)
    if (!st) return false
    const ok = (v: string | undefined) => v === 'auto' || v === 'scroll' || v === 'overlay'
    return (ok(st.overflowY) && el.scrollHeight > el.clientHeight) || (ok(st.overflowX) && el.scrollWidth > el.clientWidth)
  }
  /** Whether `el` has room left to scroll the way (`dx`, `dy`) asks. */
  const canMove = (el: HTMLElement, dx: number, dy: number) => ({
    x: dx < 0 ? el.scrollLeft > 0 : dx > 0 && el.scrollLeft + el.clientWidth < el.scrollWidth - 1,
    y: dy < 0 ? el.scrollTop > 0 : dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1,
  })
  /** The scrollable ancestors of `el`, innermost first (the page itself is not one: the window is the last resort). */
  const scrollersOf = (el: HTMLElement | null): HTMLElement[] => {
    const out: HTMLElement[] = []
    for (let p = el; p && doc && p !== doc.documentElement && p !== doc.body; p = p.parentElement) if (scrollable(p)) out.push(p)
    return out
  }
  /**
   * Scrolls the scroller that has room to go the way the pointer asks, else the window; true when something moved. The
   * scrollers looked at are those around the element under the pointer, then those around the dragged source (a pointer
   * that goes a little beyond the edge of a list, over its toolbar, still scrolls the list). Over `[data-gos-no-scroll]`
   * (a target at the edge of the screen) nothing scrolls.
   */
  const scrollStep = (c: Cur): boolean => {
    if (!scrollOpt || !doc || !win) return false
    const start = doc.elementFromPoint(c.x, c.y)
    if (isEl(start) && start.closest('[data-gos-no-scroll]')) return false
    const chain = [...scrollersOf(isEl(start) ? start : null), ...scrollersOf(c.src)]
    for (const p of new Set(chain)) {
      const r = p.getBoundingClientRect()
      const band = { left: r.left, top: r.top, right: r.left + r.width, bottom: r.top + r.height }
      const d = dragScrollDelta(c.x, c.y, band, scrollOpt.zone, scrollOpt.speed)
      const can = canMove(p, d.x, d.y)
      const dx = can.x ? d.x : 0
      const dy = can.y ? d.y : 0
      if (dx !== 0 || dy !== 0) {
        if (dx !== 0) p.scrollLeft += dx
        if (dy !== 0) p.scrollTop += dy
        return true
      }
    }
    const el = doc.scrollingElement as HTMLElement | null ?? doc.documentElement
    const d = dragScrollDelta(c.x, c.y, { left: 0, top: 0, right: win.innerWidth ?? 0, bottom: win.innerHeight ?? 0 }, scrollOpt.zone, scrollOpt.speed)
    const sy = win.scrollY ?? el.scrollTop ?? 0
    const sx = win.scrollX ?? el.scrollLeft ?? 0
    const dy = d.y < 0 ? (sy > 0 ? d.y : 0) : d.y > 0 ? (sy + (win.innerHeight ?? 0) < (el.scrollHeight ?? Infinity) - 1 ? d.y : 0) : 0
    const dx = d.x < 0 ? (sx > 0 ? d.x : 0) : d.x > 0 ? (sx + (win.innerWidth ?? 0) < (el.scrollWidth ?? Infinity) - 1 ? d.x : 0) : 0
    if ((dx !== 0 || dy !== 0) && typeof win.scrollBy === 'function') { win.scrollBy(dx, dy); return true }
    return false
  }

  // ---- the lifecycle of a press on a source

  const dispose = (c: Cur) => {
    if (cur !== c) return
    c.frameCancel?.(); c.frameCancel = null
    for (const fn of c.undo.splice(0).reverse()) { try { fn() } catch (err) { console.error(err) } }
    cur = null
  }

  const guardClick = () => {
    guardOff?.()
    if (!win) return
    const onClick = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); off() }
    const timer = setT(() => off(), guardMs)
    const off = () => {
      clearT(timer)
      win.removeEventListener('click', onClick, true)
      if (guardOff === off) guardOff = null
    }
    win.addEventListener('click', onClick, true)
    guardOff = off
  }

  // ---- several sources: the extra fingers

  const toggle = (c: Cur, el: HTMLElement) => {
    if (el === c.src) return
    const i = c.sources.indexOf(el)
    if (i < 0) {
      if (typeof multiple === 'function') {
        try { if (!multiple(c.src, el)) return } catch (err) { console.error(err); return }
      }
      c.items.push(readData(el))
      c.sources.push(el)
      el.setAttribute('data-gos-dragging', '')
    } else {
      c.sources.splice(i, 1)
      c.items.splice(i, 1)
      el.removeAttribute('data-gos-dragging')
    }
    if (c.ghost) setAttr(c.ghost.el, 'data-gos-count', c.sources.length > 1 ? String(c.sources.length) : null)
    if (i < 0) core.add(el); else core.remove(el)
    if (cur !== c) return   // cancelled from `onOver`
    markRefused(allTargets())
    vibrate(c)
    if (i < 0) call(options.onAdd, { ...info(c), added: el })
    else call(options.onRemove, { ...info(c), removed: el })
  }

  /** The extra fingers that are down, with the source each one went down on. */
  const fingers = new Map<number, { x: number; y: number; src: HTMLElement | null; slid: boolean }>()
  let unwatch: (() => void) | null = null
  const holding = (): Cur | null => (cur?.lifted && cur.multi ? cur : null)

  /**
   * Listens to the extra fingers, from the lift until the drag has ended and they are all up. In the capture phase of the
   * window, and stopped there: the app, its buttons and the Gestures instance never hear of them.
   */
  const watchFingers = () => {
    if (unwatch || !win) return
    const slid = (f: { x: number; y: number }, ev: PointerEvent) => Math.hypot(ev.clientX - f.x, ev.clientY - f.y) > holdCancelPx
    const onDown = (ev: PointerEvent) => {
      const c = holding()
      // A first finger once the drag is over: the fingers we knew are gone, even those whose `up` never came.
      if (!c) { if (ev.isPrimary && ev.pointerType === 'touch') unwatch?.(); return }
      if (ev.pointerType !== 'touch' || ev.pointerId === c.pointerId) return
      ev.stopPropagation()
      fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, src: sourceOf(ev.target), slid: false })
    }
    const onMove = (ev: PointerEvent) => {
      const f = fingers.get(ev.pointerId)
      if (!f) return
      ev.stopPropagation()
      if (slid(f, ev)) f.slid = true
    }
    const onEnd = (ev: PointerEvent) => {
      const f = fingers.get(ev.pointerId)
      if (!f) return
      ev.stopPropagation()
      fingers.delete(ev.pointerId)
      const c = holding()
      if (c) {
        if (ev.type === 'pointerup' && f.src && !f.slid && !slid(f, ev)) toggle(c, f.src)
      } else if (fingers.size === 0) { unwatch?.(); guardClick() }   // it outlived the drag: its click may still come
    }
    // While something is held: no click (a programmatic one passes) and no menu.
    const onClick = (ev: Event) => { if (holding() && ev.isTrusted !== false) { ev.stopPropagation(); ev.preventDefault() } }
    // No double-tap zoom and no click from a finger that taps.
    const onTouchEnd = (ev: Event) => { if (holding() && ev.cancelable) ev.preventDefault() }
    const bindings: [string, (ev: never) => void][] = [
      ['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onEnd], ['pointercancel', onEnd],
      ['click', onClick], ['contextmenu', onClick],
    ]
    for (const [type, fn] of bindings) win.addEventListener(type, fn as EventListener, true)
    win.addEventListener('touchend', onTouchEnd, { passive: false })
    unwatch = () => {
      for (const [type, fn] of bindings) win.removeEventListener(type, fn as EventListener, true)
      win.removeEventListener('touchend', onTouchEnd)
      fingers.clear()
      unwatch = null
    }
  }

  const tick = (c: Cur) => {
    c.frameCancel = null
    if (cur !== c || !c.lifted) return
    // The content moved under the pointer: scrolled by us, opened by the app, a target that appeared or left.
    scrollStep(c)
    if (c.dirty) {
      c.dirty = false
      const { added } = core.sync(allTargets())
      markRefused(added)
    }
    core.hover(targetAt(c.x, c.y))
    if (cur === c) c.frameCancel = frame(() => tick(c))
  }

  const lift = (c: Cur, e: GestureEvent): boolean => {
    if (cur !== c) return false
    if (c.lifted) return true
    if (core.state.phase !== 'pending' || core.state.source !== c.src || !doc) return false
    c.x = e.x; c.y = e.y
    c.data = readData(c.src)
    c.items = [c.data]
    c.lifted = true
    c.reduced = !!win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
    // The pointer is captured by the element it went down on; free it so the events stay reliable if that element goes away.
    for (const el of new Set([e.target as Element | null, c.src])) {
      if (el) releasePointer(el, c.pointerId)
    }
    makeGhost(c)
    c.src.setAttribute('data-gos-dragging', '')
    doc.documentElement.setAttribute('data-gos-drag-active', c.kind)
    c.undo.push(() => {
      for (const s of c.sources) s.removeAttribute('data-gos-dragging')
      doc.documentElement.removeAttribute('data-gos-drag-active')
    })
    const body = doc.body
    if (lockBody && body) {
      const before = { userSelect: body.style.userSelect, cursor: body.style.cursor }
      body.style.userSelect = 'none'
      body.style.cursor = 'grabbing'
      c.undo.push(() => { body.style.userSelect = before.userSelect; body.style.cursor = before.cursor })
    }
    vibrate(c)
    if (c.multi) {
      watchFingers()
      c.undo.push(() => {
        for (const f of fingers.values()) f.src = null   // still down at the end: adds nothing
        if (fingers.size === 0) unwatch?.()
      })
    }
    const Obs = (win as unknown as { MutationObserver?: typeof MutationObserver } | undefined)?.MutationObserver ?? (globalThis as { MutationObserver?: typeof MutationObserver }).MutationObserver
    if (Obs && body) {
      const mo = new Obs(() => { c.dirty = true })
      mo.observe(body, { childList: true, subtree: true })
      c.undo.push(() => mo.disconnect())
    }
    const targets = allTargets()
    core.lift(targets)
    markRefused(targets)
    c.undo.push(() => {
      for (const t of allTargets()) { t.removeAttribute('data-gos-over'); t.removeAttribute('data-gos-refused') }
      lastOver = null
    })
    core.hover(targetAt(c.x, c.y))
    c.frameCancel = frame(() => tick(c))
    return true
  }

  const move = (c: Cur, e: GestureEvent) => {
    if (cur !== c || !c.lifted) return
    c.x = e.x; c.y = e.y
    placeGhost(c)
    core.hover(targetAt(c.x, c.y))
  }

  /** The drag ends where the pointer is: a drop over an accepting target, else a cancel. */
  const finish = (c: Cur, x: number, y: number) => {
    if (cur !== c) return
    if (c.lifted) {
      c.x = x; c.y = y
      core.hover(targetAt(x, y))
    }
    const over = core.state.over
    const out = c.lifted ? core.end() : null
    const i = info(c)
    if (!c.lifted) core.release()
    releaseGhost(c, out?.type !== 'drop')
    const was = c.lifted
    dispose(c)
    if (was) { lastEnd = now(); guardClick() }
    if (out?.type === 'drop') call(options.onDrop, { ...i, target: out.target })
    else if (out?.type === 'cancel') call(options.onCancel, { ...i, reason: out.reason, target: out.reason === 'refused' ? over : null })
  }

  const abort = (c: Cur, reason: DragCancelReason) => {
    if (cur !== c) return
    const i = info(c)
    const was = c.lifted
    if (was) core.cancel(reason); else core.release()
    releaseGhost(c, true)
    dispose(c)
    if (was) { lastEnd = now(); guardClick(); call(options.onCancel, { ...i, reason, target: null }) }
  }

  /** What blocks the page while a source is pressed: text selection, the touch long-press menu and (once held) the scroll. */
  const arm = (c: Cur, touched: unknown) => {
    if (!win) return
    const block = (ev: Event) => { ev.preventDefault() }
    const blockScroll = (ev: Event) => { if (c.lifted && ev.cancelable) ev.preventDefault() }
    win.addEventListener('selectstart', block, true)
    win.addEventListener('contextmenu', block, true)
    // The browser reads whether a non-passive `touchmove` listener exists at the start of the touch: register it now,
    // prevent only once the source is lifted. Touch events keep the node the finger went down on: once it leaves the DOM
    // (a folder opened in its place) they no longer reach the window, so that node listens too (preventing twice is harmless).
    const scrollFrom: EventTarget[] = c.kind === 'mouse' ? [] : isEl(touched) ? [win, touched] : [win]
    for (const t of scrollFrom) t.addEventListener('touchmove', blockScroll, { passive: false })
    // A press that no handler resolved (another owner took it) must not leave us lifted.
    const end = (ev: Event) => {
      if ((ev as PointerEvent).pointerId !== c.pointerId) return
      if (cur === c) { if (c.lifted) abort(c, 'api'); else { core.release(); dispose(c) } }
    }
    win.addEventListener('pointerup', end)
    win.addEventListener('pointercancel', end)
    c.undo.push(() => {
      win.removeEventListener('selectstart', block, true)
      win.removeEventListener('contextmenu', block, true)
      for (const t of scrollFrom) t.removeEventListener('touchmove', blockScroll)
      win.removeEventListener('pointerup', end)
      win.removeEventListener('pointercancel', end)
    })
  }

  /** A pending press whose pointer is gone (a virtual pointer released without events) is forgotten. */
  const reap = () => {
    const c = cur
    if (c && !c.lifted && !g.pressed(c.pointerId)) { core.release(); dispose(c) }
  }

  const ownerOf = (e: GestureEvent): Cur | null => {
    const c = e.data[OWNER] as Cur | undefined
    return c && c === cur ? c : null
  }

  // ---- handlers on the Gestures instance

  const offs: (() => void)[] = []
  offs.push(
    g.on('press', (e) => {
      if (destroyed || e.button !== 'left') return
      reap()
      if (cur) return
      const src = sourceOf(e.target ?? doc?.elementFromPoint(e.x, e.y))
      if (!src || !core.press(src)) return
      const r = src.getBoundingClientRect()
      const c: Cur = {
        src, pointerId: e.pointerId, kind: e.kind, x: e.x, y: e.y, grab: { x: e.x - r.left, y: e.y - r.top },
        lifted: false, data: null, sources: [src], items: [], ghost: null, frameCancel: null, undo: [], reduced: false, dirty: false,
        multi: multiple !== false && e.kind !== 'mouse' && e.native !== undefined,   // a virtual pointer has no DOM event
      }
      cur = c
      e.data[OWNER] = c
      arm(c, e.target)
      // A mouse drags as soon as it moves. A finger waits for its hold (a scroll before it is not ours), wherever it goes
      // within `holdCancelPx`.
      if (e.kind === 'mouse') return { holdMs: null }
      return {
        holdMs, sticky: true, inside: (x: number, y: number) => c.lifted || Math.hypot(x - e.x0, y - e.y0) <= holdCancelPx,
        ...(c.multi ? { keepOnMultitouch: () => c.lifted } : {}),
      }
    }, { priority, id: 'drag.press', label: 'Source pressed' }),
    // The hold of a finger lifts the source at once (ghost, haptics, scroll lock); the first move after it is the drag.
    g.on('held', (e) => { const c = ownerOf(e); if (c) lift(c, e) }, { priority, id: 'drag.held', label: 'Source held' }),
  )
  const dragHandler = (e: GestureEvent): boolean => {
    const c = ownerOf(e)
    if (!c) return false
    if (e.phase === 'start') {
      if (!c.lifted && e.type === 'drag' && c.kind !== 'mouse') return false   // a finger that moved before its hold scrolls
      return lift(c, e)
    }
    if (e.phase === 'move') move(c, e)
    else if (e.phase === 'end') { if (e.cancelled) abort(c, (e.reason as DragCancelReason | undefined) ?? 'api'); else finish(c, e.x, e.y) }
    return true
  }
  offs.push(
    g.on('drag', dragHandler, { priority, id: 'drag.drag', label: 'Drag a source', when: { button: 'left' } }),
    g.on('holdDrag', dragHandler, { priority, id: 'drag.holdDrag', label: 'Drag a source after a hold', when: { button: 'left' } }),
    // Held, then released without moving: the same as a release in place.
    g.on('hold', (e) => {
      const c = ownerOf(e)
      if (!c?.lifted) return false
      finish(c, e.x, e.y)
      return true
    }, { priority, id: 'drag.hold', label: 'A held source released' }),
    g.on('tap', (e) => { const c = ownerOf(e); if (c && !c.lifted) { core.release(); dispose(c) } return false }, { priority, id: 'drag.tap', label: 'Source tapped' }),
    g.on('cancel', (e) => {
      const c = ownerOf(e)
      if (!c) return
      abort(c, (e.reason as DragCancelReason | undefined) ?? 'api')
    }, { priority, id: 'drag.cancel', label: 'Source press cancelled' }),
  )
  if (options.onHoldProgress) {
    offs.push(g.on('holdProgress', (e) => {
      const c = ownerOf(e)
      if (c) call(options.onHoldProgress, { source: c.src, progress: e.progress ?? 0, phase: e.phase ?? 'move' })
    }, { priority, id: 'drag.holdProgress', label: 'Hold progress on a source' }))
  }

  // ---- the container

  const onDragStart = (ev: Event) => { if (sourceOf(ev.target)) ev.preventDefault() }   // no native HTML5 drag on images and links of a source
  root.addEventListener('dragstart', onDragStart, true)
  const detach = options.attach === false ? null : attach(root, g, {
    window: win,
    track: 'window',
    capture: false,
    preventContextMenu: false,
    filter: (ev) => ev.button === 0 && !!sourceOf(ev.target),
  })

  return {
    cancel() {
      const c = cur
      if (!c) return
      if (g.pressed(c.pointerId)) g.cancel('api')
      if (cur === c) abort(c, 'api')
    },
    recentlyDragged: () => now() - lastEnd < guardMs,
    get state() {
      reap()
      const s = core.state
      return { phase: s.phase, source: s.source, sources: s.sources, over: s.over, accepted: s.accepted }
    },
    destroy() {
      if (destroyed) return
      const c = cur
      if (c) abort(c, 'api')
      destroyed = true
      unwatch?.()
      detach?.()
      root.removeEventListener('dragstart', onDragStart, true)
      for (const off of offs) off()
      guardOff?.()
      for (const f of fading) { clearT(f.timer); f.el.remove() }
      fading.clear()
      if (ownGestures) g.destroy()
    },
  }
}
