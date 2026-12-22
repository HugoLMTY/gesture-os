// DOM adapter: maps PointerEvents on an element (plus window keys/blur) to a Gestures instance.
import type { Gestures } from './gestures.ts'
import type { Button, Mods, PointerKind } from './types.ts'
import { capturePointer } from './air.ts'
import { nativeMenuAllowed } from './menu-guard.ts'
import { attachCanvas } from './presence/dom.ts'
import type { CanvasLike } from './presence/dom.ts'

export interface AttachOptions {
  preventContextMenu?: boolean    // default true: preventDefault on 'contextmenu' on el, except on editable fields, [data-gos-native-menu] and with Shift
  shiftNativeMenu?: boolean       // default true: Shift + right click opens the native menu. false: no Shift exception
  ctrlClickIsRight?: boolean      // default: true on macOS. ctrl+left becomes 'right'; mods.ctrl stays true
  capture?: boolean               // default true: capture the pointer on down (capturePointer)
  escapeCancels?: boolean         // default true
  blurCancels?: boolean           // default true: window blur cancels the press
  window?: Window                 // default globalThis.window
  filter?: (ev: PointerEvent) => boolean  // return false to ignore this pointerdown entirely
  listenCapture?: boolean         // default false: register the pointer listeners in the capture phase ({ capture: true })
  track?: 'element' | 'window'    // default 'element'. 'window': pointermove/up/cancel are listened on the window, only for pointers that went down on el
  canvas?: CanvasLike             // a presence canvas (`places.canvas(id)`): shown while el is on screen, the pointer over it becomes my cursor. Detached with the rest
  canvasPoint?: (ev: PointerEvent, box: DOMRect) => { x: number; y: number; z?: number } | null   // the cursor to publish (default: 0..1 of el's box); null: none
}

const BUTTONS: Record<number, Button> = { 0: 'left', 1: 'middle', 2: 'right' }
const KINDS: Record<string, PointerKind> = { mouse: 'mouse', touch: 'touch', pen: 'pen' }

const isMac = (): boolean => {
  const nav = (globalThis as { navigator?: { platform?: string; userAgent?: string } }).navigator
  return /Mac/.test(`${nav?.platform ?? ''} ${nav?.userAgent ?? ''}`)
}

const modsOf = (ev: { shiftKey: boolean; ctrlKey: boolean; altKey: boolean; metaKey: boolean }): Mods =>
  ({ shift: !!ev.shiftKey, ctrl: !!ev.ctrlKey, alt: !!ev.altKey, meta: !!ev.metaKey })

/** Wire an element to a Gestures instance. Returns detach. Never prevents default on pointer events. */
export function attach(el: HTMLElement, g: Gestures, opts: AttachOptions = {}): () => void {
  const win = opts.window ?? (globalThis as { window?: Window }).window
  const ctrlRight = opts.ctrlClickIsRight ?? isMac()
  const preventMenu = opts.preventContextMenu ?? true
  const shiftMenu = opts.shiftNativeMenu ?? true
  const capture = opts.capture ?? true
  const escape = opts.escapeCancels ?? true
  const blurCancels = opts.blurCancels ?? true
  const listenCapture = opts.listenCapture ?? false
  const trackWindow = (opts.track ?? 'element') === 'window' && !!win
  const down = new Set<number>()  // pointers pressed on el, only used when tracking on the window

  const onDown = (ev: PointerEvent) => {
    if (opts.filter && !opts.filter(ev)) return
    let button = BUTTONS[ev.button]
    if (!button) return  // other buttons are ignored
    if (ctrlRight && button === 'left' && ev.ctrlKey) button = 'right'
    if (capture) capturePointer(el, ev.pointerId)
    if (trackWindow) down.add(ev.pointerId)
    g.pointerDown({
      pointerId: ev.pointerId, kind: KINDS[ev.pointerType] ?? 'mouse', button,
      x: ev.clientX, y: ev.clientY, mods: modsOf(ev), target: ev.target, native: ev,
    })
  }
  const input = (ev: PointerEvent) =>
    ({ pointerId: ev.pointerId, x: ev.clientX, y: ev.clientY, mods: modsOf(ev), native: ev })
  const onMove = (ev: PointerEvent) => {
    if (trackWindow && !down.has(ev.pointerId)) return
    g.pointerMove(input(ev))
  }
  const onUp = (ev: PointerEvent) => {
    if (trackWindow && !down.delete(ev.pointerId)) return
    g.pointerUp(input(ev))
  }
  const onCancel = (ev: PointerEvent) => {
    if (trackWindow && !down.delete(ev.pointerId)) return
    g.pointerCancel(ev.pointerId, 'pointercancel')
  }
  const onMenu = (ev: Event) => { if (preventMenu && !nativeMenuAllowed(ev as MouseEvent, shiftMenu)) ev.preventDefault() }
  const onKeyDown = (ev: KeyboardEvent) => {
    g.setMods(modsOf(ev))
    if (escape && ev.key === 'Escape') g.cancel('escape')
  }
  const onKeyUp = (ev: KeyboardEvent) => g.setMods(modsOf(ev))
  const onBlur = () => g.cancel('blur')

  // [target, type, handler, capture phase]
  const moveTarget: EventTarget = trackWindow ? (win as Window) : el
  const bindings: [EventTarget, string, (ev: never) => void, boolean][] = [
    [el, 'pointerdown', onDown, listenCapture],
    [moveTarget, 'pointermove', onMove, listenCapture],
    [moveTarget, 'pointerup', onUp, listenCapture],
    [moveTarget, 'pointercancel', onCancel, listenCapture],
    [el, 'contextmenu', onMenu, false],
  ]
  if (win) bindings.push([win, 'keydown', onKeyDown, false], [win, 'keyup', onKeyUp, false])
  if (win && blurCancels) bindings.push([win, 'blur', onBlur, false])

  for (const [target, type, fn, cap] of bindings) target.addEventListener(type, fn as EventListener, { capture: cap })
  const detachCanvas = opts.canvas ? attachCanvas(el, opts.canvas, { window: win, ...(opts.canvasPoint ? { point: opts.canvasPoint } : {}) }) : null
  return () => {
    for (const [target, type, fn, cap] of bindings) target.removeEventListener(type, fn as EventListener, { capture: cap })
    down.clear()
    detachCanvas?.()
  }
}

/** `inside` helper for a 'press' handler: true while (x, y) is within the element's rectangle grown by `pad` px.
 *  The rectangle is read at each call, so it follows layout changes. */
export function insideOf(el: Element, pad = 0): (x: number, y: number) => boolean {
  return (x, y) => {
    const r = el.getBoundingClientRect()
    return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad
  }
}
