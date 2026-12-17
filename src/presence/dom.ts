// The DOM side of the places: an element that shows a canvas while it is on screen and turns the pointer over it into my
// cursor (attachCanvas). Structural on purpose: it imports nothing, so `attach(el, gestures, { canvas })` in the main entry
// does not pull the presence in. Listeners are passive and never prevent a default.

/** What the attachment reads of a canvas (`PlaceCanvas` of `createPlaces` fits). */
export interface CanvasLike {
  show(on?: boolean): void
  cursor(c: { x: number; y: number; z?: number; down?: boolean } | null): void
}

export interface AttachCanvasOptions {
  /** The cursor to publish for a pointer. Default: x, y in 0..1 of the element's box. `null`: nothing to publish (off the model). */
  point?: (ev: PointerEvent, box: DOMRect) => { x: number; y: number; z?: number } | null
  /** Default true: shown while the element is rendered and in the window (an IntersectionObserver when there is one, else while attached). `false`: shown while attached. */
  watch?: boolean
  window?: Window
}

interface Observer { observe(el: Element): void; disconnect(): void }
type ObserverCtor = new (fn: (entries: { isIntersecting: boolean; target: Element }[]) => void) => Observer

/** Shows `canvas` while `el` is on screen and publishes the pointer over it as my cursor. Returns the function that detaches
 *  (the canvas is then not shown, and my cursor is cleared). */
export function attachCanvas(el: HTMLElement, canvas: CanvasLike, o: AttachCanvasOptions = {}): () => void {
  const win = o.window ?? (globalThis as { window?: Window }).window
  const Observer = (win as { IntersectionObserver?: ObserverCtor } | undefined)?.IntersectionObserver
    ?? (globalThis as { IntersectionObserver?: ObserverCtor }).IntersectionObserver
  const watch = o.watch !== false && typeof Observer === 'function'
  let on = false
  let live = true
  const show = (v: boolean) => { if (live && v !== on) { on = v; canvas.show(v) } }

  let io: Observer | null = null
  if (watch) {
    io = new Observer!((entries) => {
      let seen = on
      for (const e of entries) if (e.target === el) seen = e.isIntersecting
      show(seen)
    })
    io.observe(el)
  } else show(true)

  const publish = (ev: PointerEvent, down: boolean) => {
    if (!on) return
    let box: DOMRect
    try { box = el.getBoundingClientRect() } catch { return }
    let p: { x: number; y: number; z?: number } | null
    if (o.point) {
      try { p = o.point(ev, box) } catch (err) { console.error(err); return }
    } else {
      if (!(box.width > 0) || !(box.height > 0)) return
      p = { x: (ev.clientX - box.left) / box.width, y: (ev.clientY - box.top) / box.height }
    }
    if (!p) return
    const c: { x: number; y: number; z?: number; down?: boolean } = { ...p }
    if (down) c.down = true
    canvas.cursor(c)
  }
  const held = (ev: PointerEvent) => ev.buttons !== undefined ? ev.buttons !== 0 : false
  const onMove = (ev: PointerEvent) => publish(ev, held(ev))
  const onDown = (ev: PointerEvent) => publish(ev, true)
  const onLeave = () => { if (on) canvas.cursor(null) }
  const bindings: [string, (ev: never) => void][] = [
    ['pointermove', onMove], ['pointerdown', onDown], ['pointerleave', onLeave], ['pointercancel', onLeave],
  ]
  for (const [type, fn] of bindings) el.addEventListener(type, fn as EventListener, { passive: true })
  return () => {
    if (!live) return
    for (const [type, fn] of bindings) el.removeEventListener(type, fn as EventListener)
    io?.disconnect()
    if (on) canvas.cursor(null)
    show(false)
    live = false
  }
}
