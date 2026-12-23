// Air pointer: a cursor that is not the mouse (a hand, a gamepad) acting on the page the way a mouse does. It hit
// tests with `elementFromPoint`, sends real (synthetic) `PointerEvent`s with a pointer id of its own, keeps the
// pressed element for the whole press and sends the `click` at the end. `setPointerCapture` refuses synthetic ids, so
// it holds the captures itself: `capturePointer` reaches them. It has the shape of a `VirtualPointer`. Nothing touches the DOM at import:
// everything is read at the call and can be injected. What it cannot do: scroll, open a native `select`, reach into
// an `iframe`, or set `:hover` / `:active` (it mirrors them with `data-gos-air`).
import type { Button, Mods, PointerKind } from './types.ts'
import type { VirtualPointer } from './virtual.ts'

export interface AirPointerOptions {
  /** What is hit-tested. Default: the global document. */
  document?: { elementFromPoint(x: number, y: number): Element | null }
  /** The `view` of the events and where their constructors are read (`PointerEvent`, `MouseEvent`, `Event`). Default: the global window. */
  window?: Window
  /** Default: 9500, then 9501… one per air pointer created (never the id of a real pointer, nor 9001 / 9100+ of the virtual pointer and the field).
   *  `capturePointer` finds the pointer by this id: with two air pointers of one id, the last one created answers. */
  pointerId?: number
  /** `pointerType` of the events. Default 'mouse'. */
  kind?: PointerKind
  /** Elements the pointer never touches (a CSS selector, matched with `closest`): under it there is nothing. Default '[data-gos-no-air]'. */
  skip?: string
  /** What counts as something to press (a CSS selector, matched with `closest`): gives `control`. Default: AIR_CONTROLS. */
  controls?: string
  /** The app's own surface (a 3D canvas…): over it the press goes to `fallback`, not to the page. */
  through?: (el: Element) => boolean
  /** The pointer that takes presses over a `through` element (and every position). Usually `createVirtualPointer(gestures)`. */
  fallback?: VirtualPointer
  /** px. While pressed, moves within this distance of where the press began are not sent (a hand trembles: a still press stays a tap). Default 0. */
  slop?: number
  /** Mirror `:hover` and `:active` with the `data-gos-air` attribute. Default true. */
  marks?: boolean
  /** Give the focus at the press, as a mouse does. Default true. */
  focus?: boolean
  /** Also send the compatibility mouse events (mouseover, mouseenter, mousemove, mousedown, mouseup, mouseout, mouseleave). Default: kind === 'mouse'. */
  mouse?: boolean
  /** Set the native controls a synthetic event cannot drive (`input type="range"`). Default true. */
  native?: boolean
  /** Clock of the double click. Default: performance.now, else Date.now. */
  now?: () => number
  /** Builds an event (tests, a page without PointerEvent). Default: `new PointerEvent` / `MouseEvent` / `Event` of the window. */
  event?: (type: string, init: AirEventInit, kind: 'pointer' | 'mouse' | 'plain') => Event
}

/** What the default factory gives the event constructor. */
export interface AirEventInit {
  bubbles: boolean
  cancelable: boolean
  composed: boolean
  view?: Window
  detail: number
  clientX: number
  clientY: number
  screenX: number
  screenY: number
  button: number
  buttons: number
  shiftKey: boolean
  ctrlKey: boolean
  altKey: boolean
  metaKey: boolean
  pointerId: number
  pointerType: PointerKind
  isPrimary: boolean
  width: number
  height: number
  pressure: number
  /** The other element of an over / out / enter / leave pair. */
  relatedTarget?: Element | null
}

export interface AirHit { el: Element | null; control: Element | null }
export interface AirPress { x: number; y: number; target: Element | null; button: Button; mods: Mods; fallback: boolean }

export interface AirPointer extends VirtualPointer {
  /** The cursor is gone (the hand left): a press in progress is cancelled, nothing is hovered any more. */
  leave(): void
  /** The element under the cursor (null: nothing, a skipped element, a `through` element, or the cursor is gone). */
  readonly over: Element | null
  /** The nearest thing to press at or above `over` (null: none, or it is disabled). */
  readonly control: Element | null
  /** The element that holds the press (null while up, and while the press is the fallback's). */
  readonly target: Element | null
  /** The element that took the press's capture with `capturePointer` (null: none, or it left the page). */
  readonly capture: Element | null
  readonly pointerId: number
  on(type: 'over', fn: (now: AirHit, was: AirHit) => void): () => void
  on(type: 'down' | 'up' | 'click' | 'cancel', fn: (e: AirPress) => void): () => void
  destroy(): void
}

/** The default `controls` selector: what counts as something to press. */
export const AIR_CONTROLS: string = 'button, a[href], input, select, textarea, label, summary, [role="button"], '
  + '[role="switch"], [role="tab"], [role="option"], [role="menuitem"], [role="menuitemcheckbox"], '
  + '[role="menuitemradio"], [role="checkbox"], [role="radio"], [role="slider"], [tabindex]:not([tabindex="-1"]), '
  + '[data-gos-handle], [data-gos-air-target]'

/** px a `touch` or `pen` press may travel and still click. */
export const AIR_TAP_PX = 15
const DOUBLE_MS = 500
const DOUBLE_PX = 6

const NATIVE_CONTROLS = 'button, input, select, textarea'
const FOCUSABLE = 'button, input, select, textarea, a[href], area[href], summary, [tabindex], [contenteditable]:not([contenteditable="false"])'
const NO_MODS: Mods = { shift: false, ctrl: false, alt: false, meta: false }
const BUTTON_CODE: Record<Button, number> = { left: 0, middle: 1, right: 2 }
const BUTTON_BIT: Record<Button, number> = { left: 1, middle: 4, right: 2 }

let nextAirId = 9500

// ---- the tree (open shadow roots are crossed)

const parentOf = (el: any): any => el.parentElement ?? (el.parentNode?.nodeType === 11 ? el.parentNode.host ?? null : null)
const chainOf = (el: Element | null): Element[] => {
  const out: Element[] = []
  for (let e: any = el; e; e = parentOf(e)) out.push(e)
  return out
}
const matches = (el: any, sel: string): boolean => el.matches?.(sel) === true
const closest = (el: Element | null, sel: string): Element | null => {
  for (let e: any = el; e;) {
    const m = e.closest?.(sel)
    if (m) return m
    const root = e.getRootNode?.()
    e = root && root !== e && root.nodeType === 11 ? root.host : null
  }
  return null
}

/** A native form control that is disabled: a mouse cannot click it. */
const nativeDisabled = (el: Element | null): boolean => {
  const c = closest(el, NATIVE_CONTROLS)
  return c !== null && matches(c, ':disabled')
}
const disabled = (control: Element): boolean => {
  if (matches(control, ':disabled') || control.getAttribute?.('aria-disabled') === 'true') return true
  // a form control says it by `:disabled` (which knows the legend exception); anything else is asked its fieldset
  return !matches(control, NATIVE_CONTROLS) && closest(control, 'fieldset:disabled') !== null
}

/** A short name for what is under the cursor: the nearest `aria-label`, else `title`, else the control's own text
 *  (trimmed, one line, at most 40 characters), else ''. The search for a name stops at the control. */
export function airLabel(el: Element | null): string {
  if (!el) return ''
  const control = closest(el, AIR_CONTROLS)
  const chain = chainOf(el)
  const end = control ? chain.indexOf(control) + 1 : chain.length
  const upTo = chain.slice(0, end > 0 ? end : chain.length)
  const short = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, 40).trim()
  for (const name of ['aria-label', 'title']) {
    for (const e of upTo) {
      const v = short(e.getAttribute?.(name))
      if (v) return v
    }
  }
  if (!control || matches(control, 'input, select, textarea')) return ''
  return short(control.textContent)
}

// ---- marks: one count per element, shared by every air pointer

type Mark = 'over' | 'down'
const MARK = 'data-gos-air'
const counts = new WeakMap<Element, { over: number; down: number; written: Mark | null }>()

function count(el: Element, was: Mark | undefined, now: Mark | undefined): void {
  let c = counts.get(el)
  if (!c) counts.set(el, (c = { over: 0, down: 0, written: null }))
  if (was) c[was]--
  if (now) c[now]++
  const want: Mark | null = c.down > 0 ? 'down' : c.over > 0 ? 'over' : null
  if (want === c.written) return
  c.written = want
  if (want) el.setAttribute?.(MARK, want)
  else el.removeAttribute?.(MARK)
}

// ---- the capture: by pointer id, so that any element can take the press of an air pointer

interface Captor {
  take(el: Element): boolean
  give(el: Element): void
  holds(el: Element): boolean
}
const captors = new Map<number, Captor[]>()   // the living air pointers, the last created of an id answers
const captorOf = (pointerId: number): Captor | undefined => {
  const same = captors.get(pointerId)
  return same?.[same.length - 1]
}
const connected = (el: unknown): boolean => (el as { isConnected?: boolean }).isConnected !== false

/** `el.setPointerCapture(pointerId)` that an air pointer understands too: from then on its moves, its release and its
 *  cancel go to `el`. True when `el` holds the pointer. Never throws. */
export function capturePointer(el: Element, pointerId: number): boolean {
  try {
    const air = captorOf(pointerId)
    if (air) return air.take(el)
    if (!el.setPointerCapture) return false
    el.setPointerCapture(pointerId)
    return true
  } catch { return false }
}

/** `el.releasePointerCapture(pointerId)`, air pointers included. Never throws. */
export function releasePointer(el: Element, pointerId: number): void {
  try {
    const air = captorOf(pointerId)
    if (air) air.give(el)
    else el.releasePointerCapture?.(pointerId)
  } catch { /* not captured */ }
}

/** Whether `el` holds the pointer: the browser's capture, or an air pointer's. Never throws. */
export function holdsPointer(el: Element, pointerId: number): boolean {
  try {
    const air = captorOf(pointerId)
    return air ? air.holds(el) : el.hasPointerCapture?.(pointerId) === true
  } catch { return false }
}

// ---- the pointer

interface PagePress {
  type: 'page'
  target: Element
  button: Button
  mods: Mods
  x0: number; y0: number
  moved: boolean               // the cursor left `slop`: from then on every move is sent
  travel: number               // farthest distance from where the press began
  compat: boolean              // mouse events are sent (`pointerdown` was not prevented)
  rank: 1 | 2                  // of the click to come
  range: HTMLInputElement | null
  capture: Element | null      // asked with `capturePointer`
  got: Element | null          // the one that was told `gotpointercapture`: the events go there
}
type Press = PagePress | { type: 'fallback'; button: Button; mods: Mods } | { type: 'void' }

export function createAirPointer(options: AirPointerOptions = {}): AirPointer {
  const kind: PointerKind = options.kind ?? 'mouse'
  const pointerId = options.pointerId ?? nextAirId++
  const skip = options.skip ?? '[data-gos-no-air]'
  const controls = options.controls ?? AIR_CONTROLS
  const slop = options.slop ?? 0
  const marks = options.marks ?? true
  const focus = options.focus ?? true
  const mouse = options.mouse ?? kind === 'mouse'
  const native = options.native ?? true
  const fallback = options.fallback
  const now = options.now ?? ((): number => (globalThis as { performance?: { now(): number } }).performance?.now() ?? Date.now())

  const doc = (): any => options.document ?? (globalThis as { document?: unknown }).document
  const win = (): any => options.window ?? (globalThis as { window?: unknown }).window

  let x = 0, y = 0
  let press: Press | null = null
  let ending: PagePress | null = null   // during its `pointerup` / `pointercancel`, a press still has its capture
  let over: Element | null = null
  let overChain: Element[] = []
  let control: Element | null = null
  let marked = new Map<Element, Mark>()
  let lastClick: { t: number; x: number; y: number; el: Element } | null = null
  let gone = 0                  // counts `leave()`, so that a release does not hover again after a leave from a handler
  let destroyed = false
  const listeners = new Map<string, Set<(...args: any[]) => void>>()

  // ---- events

  const build = (type: string, init: AirEventInit, shape: 'pointer' | 'mouse' | 'plain'): Event => {
    if (options.event) return options.event(type, init, shape)
    const w = win() ?? globalThis
    const name = shape === 'pointer' ? 'PointerEvent' : shape === 'mouse' ? 'MouseEvent' : 'Event'
    const Ctor = w[name] ?? (globalThis as any)[name]
    return new Ctor(type, init)
  }

  interface Extra {
    button?: number; buttons?: number; pressure?: number; detail?: number; mods?: Mods
    related?: Element | null; at?: { x: number; y: number }
  }

  /** Sends one event. False when a listener prevented its default. */
  const send = (to: any, type: string, shape: 'pointer' | 'mouse' | 'plain', e: Extra = {}): boolean => {
    if (!to || typeof to.dispatchEvent !== 'function') return true
    const boundary = type.endsWith('enter') || type.endsWith('leave')
    const taken = type.endsWith('pointercapture')
    const plain = shape === 'plain'
    const at = e.at ?? { x, y }
    const mods = e.mods ?? (press && press.type !== 'void' ? press.mods : NO_MODS)
    const init: AirEventInit = {
      bubbles: !boundary, cancelable: !boundary && !taken && !plain, composed: true,
      detail: e.detail ?? 0,
      clientX: at.x, clientY: at.y, screenX: at.x, screenY: at.y,
      button: e.button ?? (shape === 'mouse' ? 0 : -1), buttons: e.buttons ?? 0,
      shiftKey: mods.shift, ctrlKey: mods.ctrl, altKey: mods.alt, metaKey: mods.meta,
      pointerId, pointerType: kind, isPrimary: true, width: 1, height: 1, pressure: e.pressure ?? 0,
    }
    const view = win()
    if (view) init.view = view
    if (e.related !== undefined) init.relatedTarget = e.related
    const ev = build(type, init, shape)
    const kept = to.dispatchEvent(ev)
    return kept !== false && ev.defaultPrevented !== true
  }

  const emit = (type: string, ...args: unknown[]): void => {
    for (const fn of [...(listeners.get(type) ?? [])]) {
      try { fn(...args) } catch (err) { console.error(err) }
    }
  }

  // ---- hit test, hover, marks

  const hitAt = (px: number, py: number): { el: Element | null; through: boolean } => {
    let el: any = doc()?.elementFromPoint?.(px, py) ?? null
    for (let depth = 0; el?.shadowRoot?.elementFromPoint && depth < 20; depth++) {
      const inner = el.shadowRoot.elementFromPoint(px, py)
      if (!inner || inner === el) break
      el = inner
    }
    if (!el || closest(el, skip)) return { el: null, through: false }
    if (options.through?.(el)) return { el: null, through: true }
    return { el, through: false }
  }

  const controlOf = (el: Element | null): Element | null => {
    const c = closest(el, controls)
    return c && !disabled(c) ? c : null
  }

  const paint = (): void => {
    if (!marks) return
    const next = new Map<Element, Mark>()
    const add = (chain: Element[], mark: Mark) => {
      for (const el of chain) {
        const tag = String((el as { tagName?: string }).tagName ?? '').toUpperCase()
        if (tag !== 'BODY' && tag !== 'HTML') next.set(el, mark)
      }
    }
    add(overChain, 'over')
    if (press?.type === 'page') add(chainOf(press.target), 'down')
    for (const [el, was] of marked) if (next.get(el) !== was) count(el, was, next.get(el))
    for (const [el, mark] of next) if (!marked.has(el)) count(el, undefined, mark)
    marked = next
  }

  /** `over` and `control` follow the element under the cursor: the boundary events, as a mouse sends them. */
  const hover = (el: Element | null): void => {
    if (el === over) return
    const was = over
    const wasChain = overChain
    const chain = chainOf(el)
    over = el
    overChain = chain
    const left = wasChain.filter((e) => !chain.includes(e))
    const entered = chain.filter((e) => !wasChain.includes(e)).reverse()
    const both = (to: Element, name: string, related: Element | null) => {
      send(to, `pointer${name}`, 'pointer', { related })
      if (mouse) send(to, `mouse${name}`, 'mouse', { related })
    }
    if (was) both(was, 'out', el)
    for (const e of left) both(e, 'leave', el)
    if (el) both(el, 'over', was)
    for (const e of entered) both(e, 'enter', was)
  }

  /** Marks and the `over` listeners, after `hover`. */
  let told: AirHit = { el: null, control: null }
  const tell = (): void => {
    control = controlOf(over)
    paint()
    if (told.el === over && told.control === control) return
    const was = told
    told = { el: over, control }
    emit('over', told, was)
  }

  const settle = (el: Element | null): void => { hover(el); tell() }

  // ---- the range input, which a synthetic event cannot drive

  /** Puts the value the point says in the range. True when it changed. */
  const drive = (input: any, px: number, py: number): boolean => {
    const r = input.getBoundingClientRect()
    if (!(r.width > 0) || !(r.height > 0)) return false
    let part: number
    if (r.height > r.width) part = (r.bottom - py) / r.height
    else {
      part = (px - r.left) / r.width
      const rtl = closest(input, '[dir]')?.getAttribute?.('dir') === 'rtl' || win()?.getComputedStyle?.(input)?.direction === 'rtl'
      if (rtl) part = 1 - part
    }
    part = Math.min(1, Math.max(0, part))
    const num = (s: unknown, d: number): number => (s === '' || s === undefined || s === null || !Number.isFinite(Number(s)) ? d : Number(s))
    const min = num(input.min, 0)
    const max = Math.max(min, num(input.max, 100))
    let value = min + part * (max - min)
    const step = num(input.step, 0)
    if (step > 0) {
      value = min + Math.round((value - min) / step) * step
      if (value > max) value -= step
      const decimals = (n: number) => (String(n).split('.')[1] ?? '').length
      value = Number(value.toFixed(Math.min(20, Math.max(decimals(step), decimals(min)))))
    }
    const before = input.value
    input.value = String(value)
    return input.value !== before
  }

  // ---- the press

  /** Where the events of a press go: the element with the capture, else the pressed element, else (both left the
   *  page) its document. */
  const holder = (p: PagePress): unknown => {
    if (p.got && connected(p.got)) return p.got
    return connected(p.target) ? p.target : p.target.ownerDocument ?? doc()
  }

  const tellCapture = (p: PagePress, to: Element, type: 'gotpointercapture' | 'lostpointercapture', buttons: number): void => {
    send(to, type, 'pointer', { mods: p.mods, buttons })
  }

  /** As a browser does before each event of a pointer: a capture asked or released since the last one takes effect.
   *  An element that left the page loses it, and is told nothing. */
  const passCapture = (p: PagePress): void => {
    if (p.capture && !connected(p.capture)) p.capture = null
    const was = p.got
    const next = p.capture
    if (was === next) return
    p.got = next
    if (was && connected(was)) tellCapture(p, was, 'lostpointercapture', BUTTON_BIT[p.button])
    if (next) tellCapture(p, next, 'gotpointercapture', BUTTON_BIT[p.button])
  }

  /** The capture ends with the press. */
  const endCapture = (p: PagePress): void => {
    const was = p.got
    p.got = p.capture = null
    if (was && connected(was)) tellCapture(p, was, 'lostpointercapture', 0)
  }

  const holding = (): PagePress | null => (press?.type === 'page' ? press : ending)
  const captor: Captor = {
    take(el) {
      if (press?.type !== 'page' || !connected(el)) return false
      press.capture = el
      return true
    },
    give(el) {
      const p = holding()
      if (p && p.capture === el) p.capture = null
    },
    holds: (el) => holding()?.capture === el && connected(el),
  }
  const same = captors.get(pointerId)
  if (same) same.push(captor)
  else captors.set(pointerId, [captor])

  const info = (p: PagePress | { button: Button; mods: Mods }, target: Element | null, at: { x: number; y: number }, fell: boolean): AirPress =>
    ({ x: at.x, y: at.y, target, button: p.button, mods: { ...p.mods }, fallback: fell })

  const down = (o: { button?: Button; mods?: Partial<Mods> } = {}): void => {
    if (destroyed) return
    // a press that does not exist (over nothing, or ended by the fallback) does not block the next one: `isDown` is
    // false then, so a caller may well never release it
    if (press && press.type !== 'void' && !(press.type === 'fallback' && !fallback?.isDown)) return
    press = null
    const button = o.button ?? 'left'
    const mods: Mods = { ...NO_MODS, ...o.mods }
    const hit = hitAt(x, y)
    settle(hit.el)
    if (press) return  // a handler pressed meanwhile
    if (hit.through && fallback) {
      press = { type: 'fallback', button, mods }
      fallback.move(x, y)
      fallback.down(o)
      if (fallback.isDown) emit('down', info(press, null, { x, y }, true))
      return
    }
    const el = hit.el
    if (!el) { press = { type: 'void' }; return }

    const prev = lastClick
    const again = button === 'left' && prev !== null && now() - prev.t < DOUBLE_MS
      && Math.hypot(x - prev.x, y - prev.y) < DOUBLE_PX && chainOf(el).includes(prev.el)
    const p: PagePress = {
      type: 'page', target: el, button, mods, x0: x, y0: y, moved: false, travel: 0, compat: mouse, rank: again ? 2 : 1, range: null,
      capture: null, got: null,
    }
    press = p
    const at = { at: { x, y }, button: BUTTON_CODE[button], buttons: BUTTON_BIT[button], mods }
    const free = send(el, 'pointerdown', 'pointer', { ...at, pressure: 0.5 })
    if (press !== p) return
    if (!free) p.compat = false
    const allowed = free && (!p.compat || send(el, 'mousedown', 'mouse', { ...at, detail: p.rank }))
    if (press !== p) return
    if (allowed && focus) {
      const f = chainOf(el).find((e) => matches(e, FOCUSABLE) && !(matches(e, NATIVE_CONTROLS) && matches(e, ':disabled'))) as
        (Element & { focus?: (o: { preventScroll: boolean }) => void }) | undefined
      f?.focus?.({ preventScroll: true })
      if (press !== p) return
    }
    if (allowed && native && button === 'left') {
      const range = closest(el, 'input[type="range"]') as HTMLInputElement | null
      if (range && !matches(range, ':disabled')) {
        p.range = range
        drive(range, x, y)
        send(range, 'input', 'plain')
        if (press !== p) return
      }
    }
    paint()
    emit('down', info(p, p.target, { x, y }, false))
  }

  const move = (nx: number, ny: number): void => {
    if (destroyed) return
    x = nx; y = ny
    fallback?.move(x, y)
    const p = press
    if (p?.type === 'fallback') return
    if (p?.type === 'page') {
      const d = Math.hypot(x - p.x0, y - p.y0)
      p.travel = Math.max(p.travel, d)
      if (!p.moved && d <= slop) return
      p.moved = true
      passCapture(p)
      if (press !== p) return
      const to = holder(p)
      const e = { buttons: BUTTON_BIT[p.button] }
      send(to, 'pointermove', 'pointer', { ...e, pressure: 0.5 })
      if (press !== p) return
      if (p.compat) send(to, 'mousemove', 'mouse', e)
      if (press === p && p.range && drive(p.range, x, y)) send(p.range, 'input', 'plain')
      return
    }
    const hit = hitAt(x, y)
    hover(hit.el)
    if (over) {
      send(over, 'pointermove', 'pointer')
      if (mouse && over) send(over, 'mousemove', 'mouse')
    }
    tell()
  }

  /** The click a mouse would send for this release. Returns the element of a `click`, if one left.
   *  `taken` had the capture at the release: it then stands for what is under the cursor, as in Chrome. */
  const clickOf = (p: PagePress, at: { x: number; y: number }, taken: Element | null): Element | null => {
    if (kind !== 'mouse' && p.travel > AIR_TAP_PX) return null
    if (taken && (!connected(taken) || !connected(p.target))) return null
    const hit = taken ?? hitAt(at.x, at.y).el
    const held = chainOf(p.target)
    const el = chainOf(hit).find((e) => held.includes(e))
    if (!el || nativeDisabled(el)) return null
    const base = { at, mods: p.mods, button: BUTTON_CODE[p.button] }
    if (p.button !== 'left') {
      lastClick = null
      if (p.button === 'right') send(el, 'contextmenu', 'mouse', base)
      send(el, 'auxclick', 'pointer', { ...base, detail: 1 })
      return null
    }
    const rank = p.rank === 2 && lastClick?.el === el ? 2 : 1
    lastClick = rank === 2 ? null : { t: now(), x: at.x, y: at.y, el }
    send(el, 'click', 'pointer', { ...base, detail: rank })
    if (rank === 2) send(el, 'dblclick', 'mouse', { ...base, detail: 2 })
    return el
  }

  const up = (): void => {
    if (destroyed) return
    const p = press
    if (!p) return
    press = null
    if (p.type === 'void') return
    const epoch = gone
    if (p.type === 'fallback') {
      fallback?.up()
      emit('up', info(p, null, { x, y }, true))
      if (epoch === gone && !press) settle(hitAt(x, y).el)
      return
    }
    const at = p.moved ? { x, y } : { x: p.x0, y: p.y0 }
    ending = p
    passCapture(p)
    const to = holder(p)
    const taken = to === p.got ? p.got : null
    const e = { at, mods: p.mods, button: BUTTON_CODE[p.button] }
    send(to, 'pointerup', 'pointer', e)
    if (p.compat) send(to, 'mouseup', 'mouse', { ...e, detail: p.rank })
    endCapture(p)
    ending = null
    const clicked = clickOf(p, at, taken)
    if (p.range) send(p.range, 'change', 'plain')
    if (epoch === gone && !press && !destroyed) settle(hitAt(x, y).el)
    emit('up', info(p, p.target, at, false))
    if (clicked) emit('click', info(p, clicked, at, false))
  }

  /** `rehover`: hover what is under the cursor again (not when the cursor leaves). */
  const stop = (rehover: boolean): void => {
    const p = press
    press = null
    if (!p || p.type === 'void') return
    if (p.type === 'fallback') {
      fallback?.cancel()
      if (rehover) settle(hitAt(x, y).el)
      emit('cancel', info(p, null, { x, y }, true))
      return
    }
    const epoch = gone
    ending = p
    passCapture(p)
    send(holder(p), 'pointercancel', 'pointer', { mods: p.mods })
    endCapture(p)
    ending = null
    if (rehover && epoch === gone && !press) settle(hitAt(x, y).el)
    else paint()
    emit('cancel', info(p, p.target, { x, y }, false))
  }

  const leave = (): void => {
    if (destroyed) return
    gone++
    stop(false)
    settle(null)
    fallback?.leave?.()
  }

  function on(type: string, fn: (...args: any[]) => void): () => void {
    if (destroyed) return () => {}
    let set = listeners.get(type)
    if (!set) listeners.set(type, (set = new Set()))
    set.add(fn)
    return () => { set.delete(fn) }
  }

  return {
    move,
    down,
    up,
    cancel: () => { if (!destroyed) stop(true) },
    leave,
    on,
    destroy() {
      if (destroyed) return
      leave()
      destroyed = true
      listeners.clear()
      const all = captors.get(pointerId)
      if (all) {
        const i = all.indexOf(captor)
        if (i >= 0) all.splice(i, 1)
        if (!all.length) captors.delete(pointerId)
      }
    },
    pointerId,
    get x() { return x },
    get y() { return y },
    get isDown() { return press?.type === 'page' || (press?.type === 'fallback' && fallback!.isDown) },
    get over() { return over },
    get control() { return control },
    get target() { return press?.type === 'page' ? press.target : null },
    get capture() { return press?.type === 'page' && press.capture && connected(press.capture) ? press.capture : null },
  } as AirPointer
}
