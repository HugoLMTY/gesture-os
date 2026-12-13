// DOM adapter: maps PointerEvents on an element (plus window keys/blur) to a Gestures instance.
import type { Gestures } from './gestures.ts'
import type { Button, Mods, PointerKind } from './types.ts'

export interface AttachOptions {
  preventContextMenu?: boolean    // default true: preventDefault on 'contextmenu' on el
  ctrlClickIsRight?: boolean      // default: true on macOS. ctrl+left becomes 'right'; mods.ctrl stays true
  capture?: boolean               // default true: setPointerCapture on down
  escapeCancels?: boolean         // default true
  window?: Window                 // default globalThis.window
  filter?: (ev: PointerEvent) => boolean  // return false to ignore this pointerdown entirely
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
  const capture = opts.capture ?? true
  const escape = opts.escapeCancels ?? true

  const onDown = (ev: PointerEvent) => {
    if (opts.filter && !opts.filter(ev)) return
    let button = BUTTONS[ev.button]
    if (!button) return  // other buttons are ignored
    if (ctrlRight && button === 'left' && ev.ctrlKey) button = 'right'
    if (capture) { try { el.setPointerCapture(ev.pointerId) } catch { /* not capturable: fine */ } }
    g.pointerDown({
      pointerId: ev.pointerId, kind: KINDS[ev.pointerType] ?? 'mouse', button,
      x: ev.clientX, y: ev.clientY, mods: modsOf(ev), target: ev.target, native: ev,
    })
  }
  const input = (ev: PointerEvent) =>
    ({ pointerId: ev.pointerId, x: ev.clientX, y: ev.clientY, mods: modsOf(ev), native: ev })
  const onMove = (ev: PointerEvent) => g.pointerMove(input(ev))
  const onUp = (ev: PointerEvent) => g.pointerUp(input(ev))
  const onCancel = (ev: PointerEvent) => g.pointerCancel(ev.pointerId, 'pointercancel')
  const onMenu = (ev: Event) => { if (preventMenu) ev.preventDefault() }
  const onKeyDown = (ev: KeyboardEvent) => {
    g.setMods(modsOf(ev))
    if (escape && ev.key === 'Escape') g.cancel('escape')
  }
  const onKeyUp = (ev: KeyboardEvent) => g.setMods(modsOf(ev))
  const onBlur = () => g.cancel('blur')

  const bindings: [EventTarget, string, (ev: never) => void][] = [
    [el, 'pointerdown', onDown], [el, 'pointermove', onMove], [el, 'pointerup', onUp],
    [el, 'pointercancel', onCancel], [el, 'contextmenu', onMenu],
  ]
  if (win) bindings.push([win, 'keydown', onKeyDown], [win, 'keyup', onKeyUp], [win, 'blur', onBlur])

  for (const [target, type, fn] of bindings) target.addEventListener(type, fn as EventListener)
  return () => { for (const [target, type, fn] of bindings) target.removeEventListener(type, fn as EventListener) }
}
