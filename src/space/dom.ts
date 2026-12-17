// The DOM side of a free page: a stage that gives each element of a `Space` its own `div`, places it, keeps the applications
// of the windows attached to their bodies and drives the grabs from the pointers of the host. It writes the geometry and
// `data-gos-*` attributes and nothing else: the look is the page's CSS. No key listener, no timer. Nothing happens at import
// time, and nothing throws. EXPERIMENTAL: see src/space/index.ts.
import type { AppEmbed } from '../apps/core.ts'
import type { SpacePlaced } from './geometry.ts'
import type { Space, SpaceEdge, SpaceGrab, SpaceHit } from './core.ts'

export interface SpaceStageOptions {
  /** The window whose `ResizeObserver` and document are used. Default: the host's own. */
  window?: Window
  /**
   * Called once when the node of an element is made: draw its frame (a bar, a title, buttons) in `node` and return the
   * node that receives the application (a window) or the content (a zone, a control). Default: `node` itself.
   */
  frame?(node: HTMLElement, placed: SpacePlaced, space: Space): HTMLElement | void
  /** Called at every pass for every element, after its attributes are written: update what your frame shows. */
  update?(node: HTMLElement, placed: SpacePlaced, space: Space): void
  /** px, given to `space.hit`. Defaults 36 and 10. */
  bar?: number
  edge?: number
  /** The stage listens to the pointers of `host` and drives the grabs. Default true. */
  pointers?: boolean
  /** The stage follows the size of `host` (`space.setView`). Default true. */
  observe?: boolean
}

type Observer = { observe(el: Element): void; unobserve(el: Element): void; disconnect(): void }
type ObserverClass = new (cb: (entries: { target: Element }[]) => void) => Observer

interface Node_ {
  id: string
  el: HTMLElement
  body: HTMLElement
  /** The embed attached to the body now. */
  embed: AppEmbed | null
  /** The element has no size of its own (zone or control): the stage measures it. */
  measured: boolean
  /** A `resize` of the application was held back by a frozen grab. */
  pending: boolean
  /** What was written: attributes (`null`: absent), style properties, to write only on a change. */
  attrs: Map<string, string | null>
  style: Map<string, string | null>
}

const cssUrl = (s: string): string => `url("${s.replace(/[\\"\n\r]/g, (c) => (c === '"' ? '%22' : c === '\\' ? '%5C' : ''))}")`

/**
 * Draws `space` in `host`: one `div` child per element of `space.resolved`, created once and never reordered or moved
 * (an iframe or a canvas must not move), removed when the element leaves the page. Returns the undo, which removes the
 * listeners, cancels the grabs the stage holds, detaches the embeds, removes the nodes and disconnects the observers.
 * The stage neither destroys the space nor the registry.
 */
export function createSpaceStage(host: HTMLElement, space: Space, o: SpaceStageOptions = {}): () => void {
  const opt: SpaceStageOptions = typeof o === 'object' && o !== null ? o : {}
  const win = opt.window ?? (host?.ownerDocument?.defaultView as Window | null | undefined) ?? (globalThis as { window?: Window }).window
  const doc = host?.ownerDocument ?? win?.document
  if (!host || !doc || typeof doc.createElement !== 'function') return () => {}
  const hostEl = host
  const bar = typeof opt.bar === 'number' && opt.bar >= 0 ? opt.bar : 36
  const edge = typeof opt.edge === 'number' && opt.edge >= 0 ? opt.edge : 10
  const hitOptions = { bar, edge }

  const nodes = new Map<string, Node_>()
  const byElement = new Map<Element, { node: Node_; what: 'node' | 'body' }>()
  let hostObserved = false
  let dead = false

  // ---- observer
  const RO = (win as { ResizeObserver?: ObserverClass } | undefined)?.ResizeObserver ?? (globalThis as { ResizeObserver?: ObserverClass }).ResizeObserver
  let observer: Observer | null = null
  const watch = (el: Element) => { try { observer?.observe(el) } catch { /* not observable */ } }
  const unwatch = (el: Element) => { try { observer?.unobserve(el) } catch { /* already gone */ } }

  const frozenHeld = (id: string): boolean => {
    try { return space.grabs().some((g) => g.id === id && g.mode === 'frozen') } catch { return false }
  }
  const sendResize = (n: Node_) => {
    n.pending = false
    try { if (n.embed) space.apps?.resize(n.embed.run) } catch { /* the application's problem */ }
  }
  const measureNode = (n: Node_) => {
    let w = 0
    let h = 0
    try { const r = n.el.getBoundingClientRect(); w = Number(r.width); h = Number(r.height) } catch { return }
    if (!(w > 0 || h > 0) || !Number.isFinite(w) || !Number.isFinite(h)) return
    try { space.measure(n.id, { width: Math.round(w), height: Math.round(h) }) } catch { /* ignored */ }
  }
  const viewNow = () => {
    if (opt.observe === false) return
    try { space.setView({ width: hostEl.clientWidth || 0, height: hostEl.clientHeight || 0 }) } catch { /* ignored */ }
  }
  if (typeof RO === 'function') {
    try {
      observer = new RO((entries) => {
        if (dead) return
        for (const e of entries) {
          if (e.target === (hostEl as unknown as Element)) { viewNow(); continue }
          const hit = byElement.get(e.target)
          if (!hit) continue
          if (hit.what === 'node') measureNode(hit.node)
          else if (hit.node.embed) { if (frozenHeld(hit.node.id)) hit.node.pending = true; else sendResize(hit.node) }
        }
      })
    } catch { observer = null }
  }

  // ---- writes (only what changed)
  const attr = (n: Node_, name: string, value: string | null) => {
    if (n.attrs.get(name) === value && n.attrs.has(name)) return
    n.attrs.set(name, value)
    if (value === null) n.el.removeAttribute(name)
    else n.el.setAttribute(name, value)
  }
  const bodyAttr = (n: Node_, name: string, value: string | null) => {
    const key = `body:${name}`
    if (n.attrs.get(key) === value && n.attrs.has(key)) return
    n.attrs.set(key, value)
    if (value === null) n.body.removeAttribute(name)
    else n.body.setAttribute(name, value)
  }
  const css = (n: Node_, name: string, value: string | null) => {
    if (n.style.get(name) === value && n.style.has(name)) return
    n.style.set(name, value)
    if (value === null) n.el.style.removeProperty(name)
    else n.el.style.setProperty(name, value)
  }

  const make = (p: SpacePlaced): Node_ => {
    const el = doc.createElement('div') as HTMLElement
    const n: Node_ = { id: p.id, el, body: el, embed: null, measured: false, pending: false, attrs: new Map(), style: new Map() }
    try {
      const made = opt.frame?.(el, p, space)
      if (made && typeof made === 'object') n.body = made
    } catch { n.body = el }
    nodes.set(p.id, n)
    if (p.element.kind === 'window') {
      n.body.setAttribute('data-gos-space-body', '')
      byElement.set(n.body, { node: n, what: 'body' })
    } else byElement.set(el, { node: n, what: 'node' })
    attr(n, 'data-gos-space', p.id)
    css(n, 'position', 'absolute')
    css(n, 'left', '0')
    css(n, 'top', '0')
    hostEl.appendChild(el)
    if (p.element.kind === 'window') watch(n.body)
    return n
  }

  const drop = (n: Node_) => {
    nodes.delete(n.id)
    byElement.delete(n.el)
    byElement.delete(n.body)
    unwatch(n.el)
    unwatch(n.body)
    if (n.embed) { try { n.embed.attach(null) } catch { /* gone */ } n.embed = null }
    try { (n.el.parentNode ?? hostEl).removeChild(n.el) } catch { /* removed by the page */ }
  }

  const pass = () => {
    const list = space.resolved.elements
    const ids = new Set<string>()
    let top = 0
    for (const p of list) if (p.order > top) top = p.order
    const grabs = space.grabs()
    for (const p of list) ids.add(p.id)
    for (const n of [...nodes.values()]) if (!ids.has(n.id)) drop(n)
    for (const p of list) {
      const n = nodes.get(p.id) ?? make(p)
      const e = p.element
      attr(n, 'data-gos-kind', e.kind)
      attr(n, 'data-gos-layer', p.layer)
      attr(n, 'hidden', p.shown ? null : '')
      const g = grabs.find((x) => x.id === p.id)
      attr(n, 'data-gos-grab', g ? g.kind : null)
      attr(n, 'data-gos-magnet', g && g.to.length > 0 ? '' : null)
      // The size: a window's, a zone's or a control's own when it has one, else the content's, measured.
      const ownW = e.kind === 'window' || e.width !== null
      const ownH = e.kind === 'window' || e.height !== null
      css(n, 'width', ownW && !p.unsized ? `${Math.round(p.rect.width)}px` : null)
      css(n, 'height', ownH && !p.unsized ? `${Math.round(p.rect.height)}px` : null)
      css(n, 'transform', `translate3d(${Math.round(p.rect.x)}px, ${Math.round(p.rect.y)}px, 0)`)
      css(n, 'z-index', String(p.layer === 'view' ? p.order + top + 1 : p.order))
      const measured = e.kind !== 'window' && (e.width === null || e.height === null)
      if (measured !== n.measured) {
        n.measured = measured
        if (measured) watch(n.el)
        else { unwatch(n.el); try { space.measure(n.id, null) } catch { /* ignored */ } }
      }
      if (e.kind === 'window') {
        const mount = space.mountOf(p.id)
        attr(n, 'data-gos-mount', mount)
        attr(n, 'data-gos-max', e.max === true ? '' : null)
        bodyAttr(n, 'inert', mount === 'animated' ? null : '')
        const embed = space.embedOf(p.id)
        const want = (mount === 'animated' || mount === 'frozen') && embed ? embed : null
        if (want !== n.embed) {
          const had = n.embed
          n.embed = want
          if (had) { try { had.attach(null) } catch { /* gone */ } }
          if (want) { try { want.attach(n.body) } catch { /* the application's problem */ } }
        }
        const thumb = space.thumbnailOf(p.id)
        attr(n, 'data-gos-thumb', thumb ? '' : null)
        css(n, '--gos-space-thumb', thumb ? cssUrl(thumb) : null)
        if (n.pending && !frozenHeld(p.id)) sendResize(n)
      } else {
        attr(n, 'data-gos-mount', null)
      }
      try { opt.update?.(n.el, p, space) } catch { /* the page's problem */ }
    }
  }

  // A pass can change the core (attach mounts, mounting changes the state): run the pass once more, without recursion.
  let busy = false
  let again = false
  const sync = () => {
    if (dead) return
    if (busy) { again = true; return }
    busy = true
    try { do { again = false; pass() } while (again && !dead) } finally { busy = false }
  }

  const offs: (() => void)[] = []
  for (const type of ['layout', 'budget', 'embeds', 'thumbnail', 'grab', 'page'] as const) offs.push(space.on(type, sync))

  if (observer && opt.observe !== false) { hostObserved = true; try { observer.observe(hostEl as unknown as Element) } catch { hostObserved = false } }
  viewNow()
  sync()

  // ---- pointers
  const held = new Map<number, { grab: SpaceGrab }>()
  const listeners: [string, (e: any) => void][] = []
  const hoverNow = (part: string | null) => {
    if (part === null) { if (hostEl.getAttribute('data-gos-hover') !== null) hostEl.removeAttribute('data-gos-hover') }
    else if (hostEl.getAttribute('data-gos-hover') !== part) hostEl.setAttribute('data-gos-hover', part)
  }
  if (opt.pointers !== false && typeof hostEl.addEventListener === 'function') {
    const pointOf = (e: PointerEvent | MouseEvent) => {
      const r = hostEl.getBoundingClientRect()
      return { x: e.clientX - r.left - (hostEl.clientLeft || 0), y: e.clientY - r.top - (hostEl.clientTop || 0) }
    }
    const noGrab = (e: Event): boolean => {
      const t = e.target as (Element & { closest?: (s: string) => Element | null }) | null
      try { return !!t?.closest?.('[data-gos-no-grab]') } catch { return false }
    }
    const hitOf = (point: { x: number; y: number }): SpaceHit | null => { try { return space.hit(point, hitOptions) } catch { return null } }
    const end = (e: PointerEvent) => {
      try { if (hostEl.hasPointerCapture?.(e.pointerId)) hostEl.releasePointerCapture(e.pointerId) } catch { /* gone */ }
    }
    const on = (type: string, fn: (e: any) => void) => { hostEl.addEventListener(type, fn); listeners.push([type, fn]) }

    // What a press means here: only what the controller allows, so a plain press never makes it say `refused`.
    const hoverOf = (hit: SpaceHit | null): string | null => {
      if (!hit || hit.part === 'body') return null
      try {
        if (hit.part === 'bar') return space.can('move', hit.id) ? 'bar' : null
        return space.can('resize', hit.id) ? hit.part : null
      } catch { return null }
    }
    on('pointerdown', (e: PointerEvent) => {
      if (dead || e.button !== 0) return
      const point = pointOf(e)
      const hit = hitOf(point)
      if (!hit || noGrab(e)) return
      let part: 'bar' | 'body' | SpaceEdge = hit.part
      if (part !== 'bar' && part !== 'body' && !space.can('resize', hit.id)) {
        // A press on a border that cannot be resized is a press on the bar when it is within the bar of the top (a tile's top
        // corner still starts its reorder), else on the body.
        const r = space.rectOf(hit.id)
        part = r && point.y - r.y < bar ? 'bar' : 'body'
      }
      if (part === 'body') { if (space.can('raise', hit.id)) space.raise(hit.id); return }
      if (part === 'bar' && !space.can('move', hit.id)) { if (space.can('raise', hit.id)) space.raise(hit.id); return }
      const grab = part === 'bar'
        ? space.grab(hit.id, { at: point, pointer: String(e.pointerId) })
        : space.grab(hit.id, { at: point, pointer: String(e.pointerId), kind: 'resize', edge: part })
      if (!grab) return
      held.set(e.pointerId, { grab })
      hoverNow(part)
      try { hostEl.setPointerCapture(e.pointerId) } catch { /* not capturable */ }
      e.preventDefault()
    })
    on('pointermove', (e: PointerEvent) => {
      if (dead) return
      const h = held.get(e.pointerId)
      if (h) { h.grab.move(pointOf(e), { free: e.altKey === true }); return }
      if (held.size > 0 || e.buttons) return
      const hit = hitOf(pointOf(e))
      hoverNow(!noGrab(e) ? hoverOf(hit) : null)
    })
    on('pointerup', (e: PointerEvent) => {
      const h = held.get(e.pointerId)
      if (!h) return
      held.delete(e.pointerId)
      h.grab.move(pointOf(e), { free: e.altKey === true })
      h.grab.drop()
      end(e)
      if (held.size === 0) hoverNow(null)
    })
    const cancel = (e: PointerEvent) => {
      const h = held.get(e.pointerId)
      if (!h) return
      held.delete(e.pointerId)
      h.grab.cancel()
      end(e)
    }
    on('pointercancel', cancel)
    on('lostpointercapture', cancel)
    on('pointerleave', () => { if (held.size === 0) hoverNow(null) })
    on('dblclick', (e: MouseEvent) => {
      if (dead || noGrab(e)) return
      const hit = hitOf(pointOf(e))
      if (hit && hit.part === 'bar' && space.can('max', hit.id)) space.max(hit.id)
    })
  }

  return () => {
    if (dead) return
    dead = true
    for (const [type, fn] of listeners) { try { hostEl.removeEventListener(type, fn) } catch { /* gone */ } }
    for (const off of offs) { try { off() } catch { /* gone */ } }
    for (const { grab } of held.values()) { try { grab.cancel() } catch { /* already over */ } }
    held.clear()
    for (const n of [...nodes.values()]) drop(n)
    try { if (hostObserved) observer?.unobserve(hostEl as unknown as Element) } catch { /* gone */ }
    try { observer?.disconnect() } catch { /* nothing to release */ }
    observer = null
    try { hostEl.removeAttribute?.('data-gos-hover') } catch { /* gone */ }
  }
}
