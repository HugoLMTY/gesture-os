// The DOM side of a free page: a stage that gives each element of a `Space` its own `div`, places it, keeps the applications
// of the windows attached to their bodies and drives the grabs from the pointers of the host. It writes the geometry and
// `data-gos-*` attributes and nothing else: the look is the page's CSS. No key listener, no timer. Nothing happens at import
// time, and nothing throws. EXPERIMENTAL: see src/space/index.ts.
import type { AppEmbed, AppPlaceGrab, AppPlaceGrabOptions, AppPlacer } from '../apps/core.ts'
import type { SpacePlaced } from './geometry.ts'
import type { Space, SpaceEdge, SpaceGrab, SpaceHit } from './core.ts'
import { capturePointer, holdsPointer, releasePointer } from '../air.ts'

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
  /** A zone: the embed it was given to (`embed.place(zone, body)`) and under which name. */
  given: { embed: AppEmbed; zone: string } | null
  /** A window: the embed that has our placer, the placer, and what `space.can('detach')` answered when it was last told. */
  placer: { embed: AppEmbed; placer: AppPlacer; can: boolean } | null
  /** What was written: attributes (`null`: absent), style properties, to write only on a change. */
  attrs: Map<string, string | null>
  style: Map<string, string | null>
}

/** The native controls a press on which is never a press on a handle (the same list as `NO_DRAG_SELECTOR` of `gesture-os/panels`, which this entry does not import), with `[data-gos-no-drag]`. */
const NO_DRAG_TAGS = new Set(['button', 'a', 'input', 'select', 'textarea'])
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
  const captureEl = hostEl as unknown as Element   // for the capture functions, which take any element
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
    const n: Node_ = { id: p.id, el, body: el, embed: null, measured: false, pending: false, given: null, placer: null, attrs: new Map(), style: new Map() }
    try {
      const made = opt.frame?.(el, p, space)
      if (made && typeof made === 'object') n.body = made
    } catch { n.body = el }
    nodes.set(p.id, n)
    // The content of a zone is the application's: only the frame around it (a handle the host draws) starts a grab of the page.
    if (p.element.kind === 'zone' && n.body !== el) { try { n.body.setAttribute('data-gos-no-grab', '') } catch { /* not an element */ } }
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
    if (n.given) { try { n.given.embed.place(n.given.zone, null) } catch { /* gone */ } n.given = null }
    if (n.placer) { try { n.placer.embed.setPlacer(null) } catch { /* gone */ } n.placer = null }
    try { (n.el.parentNode ?? hostEl).removeChild(n.el) } catch { /* removed by the page */ }
  }

  // ---- zones that leave their window: the places given to the applications and the placer that answers them
  const held = new Map<number, { grab: SpaceGrab }>()
  const pageOf = (clientX: number, clientY: number) => {
    const r = hostEl.getBoundingClientRect()
    return { x: clientX - r.left - (hostEl.clientLeft || 0), y: clientY - r.top - (hostEl.clientTop || 0) }
  }
  const zoneOut = (owner: string, zone: string): boolean => {
    try { return space.resolved.elements.some((q) => q.element.kind === 'zone' && q.element.owner === owner && q.element.zone === zone) } catch { return true }
  }
  const placerOf = (owner: string): AppPlacer => ({
    can(zone) {
      try { return !dead && typeof zone === 'string' && space.can('detach', owner) && !zoneOut(owner, zone) } catch { return false }
    },
    grab(zone, o: AppPlaceGrabOptions): AppPlaceGrab | null {
      if (dead || typeof o !== 'object' || o === null) return null
      let g: SpaceGrab | null = null
      try {
        const at = pageOf(o.at.x, o.at.y)
        const corner = pageOf(o.rect.x, o.rect.y)
        const pointer = o.pointer ?? (o.pointerId !== undefined ? String(o.pointerId) : undefined)
        g = space.grabZone(owner, zone, { at, rect: { x: corner.x, y: corner.y, width: o.rect.width, height: o.rect.height }, ...(pointer !== undefined ? { pointer } : {}), ...(o.layer !== undefined ? { layer: o.layer } : {}) })
      } catch { g = null }
      if (!g) return null
      const grab = g
      const id = o.pointerId
      // The stage listens to the pointers: it carries the zone itself, from this pointer's events to its release.
      const driven = typeof id === 'number' && opt.pointers !== false
      if (driven) {
        held.set(id, { grab })
        capturePointer(captureEl, id)
      }
      const done = () => { if (driven && held.get(id)?.grab === grab) { held.delete(id); if (holdsPointer(captureEl, id)) releasePointer(captureEl, id) } }
      return {
        move: (point) => { try { const q = pageOf(point.x, point.y); grab.move(q) } catch { /* ignored */ } },
        drop: () => { try { done(); return grab.drop() } catch { return false } },
        cancel: () => { try { done(); grab.cancel() } catch { /* ignored */ } },
      }
    },
    home(zone) {
      if (dead) return false
      try {
        const lists = [space.page.elements, ...Object.values(space.page.layouts ?? {})]
        const z = space.resolved.elements.find((q) => q.element.kind === 'zone' && q.element.owner === owner && q.element.zone === zone && lists.some((l) => l.some((e) => e.id === q.id)))
        return z ? space.attach(z.id) : false
      } catch { return false }
    },
  })

  const pass = () => {
    const list = space.resolved.elements
    const ids = new Set<string>()
    let top = 0
    for (const p of list) if (p.order > top) top = p.order
    const grabs = space.grabs()
    const heldBy = new Map<string, string>()
    for (const h of space.holds()) heldBy.set(h.id, h.by)
    const attachIds = new Set<string>()
    for (const g of grabs) if (g.attach === true) { attachIds.add(g.id); if (g.owner !== undefined) attachIds.add(g.owner) }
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
      attr(n, 'data-gos-held', heldBy.get(p.id) ?? null)
      attr(n, 'data-gos-magnet', g && g.to.length > 0 ? '' : null)
      attr(n, 'data-gos-attach', attachIds.has(p.id) ? '' : null)
      attr(n, 'data-gos-zone', e.kind === 'zone' ? e.zone : null)
      attr(n, 'data-gos-owner', e.kind === 'zone' ? e.owner : null)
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
        // The application gets the placer once (again when the answer of `can('detach')` changes, so that it can show or hide its handle).
        if (embed) {
          let can = false
          try { can = space.can('detach', p.id) } catch { can = false }
          if (!n.placer || n.placer.embed !== embed) {
            if (n.placer) { try { n.placer.embed.setPlacer(null) } catch { /* gone */ } }
            n.placer = { embed, placer: placerOf(p.id), can }
            try { embed.setPlacer(n.placer.placer) } catch { /* the application's problem */ }
          } else if (n.placer.can !== can) {
            n.placer.can = can
            try { embed.setPlacer(n.placer.placer) } catch { /* the application's problem */ }
          }
        } else if (n.placer) {
          try { n.placer.embed.setPlacer(null) } catch { /* gone */ }
          n.placer = null
        }
      } else {
        attr(n, 'data-gos-mount', null)
        if (e.kind === 'zone') {
          // The application that owns the zone draws it in this node (its body) for as long as the zone is out.
          const embed = space.embedOf(e.owner)
          if (n.given && (n.given.embed !== embed || n.given.zone !== e.zone)) {
            try { n.given.embed.place(n.given.zone, null) } catch { /* gone */ }
            n.given = null
          }
          if (!n.given && embed) {
            n.given = { embed, zone: e.zone }
            try { embed.place(e.zone, n.body) } catch { /* the application's problem */ }
          }
        }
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
  for (const type of ['layout', 'budget', 'embeds', 'thumbnail', 'grab', 'hold', 'page'] as const) offs.push(space.on(type, sync))

  if (observer && opt.observe !== false) { hostObserved = true; try { observer.observe(hostEl as unknown as Element) } catch { hostObserved = false } }
  viewNow()
  sync()

  // ---- pointers
  const listeners: [string, (e: any) => void][] = []
  const hoverNow = (part: string | null) => {
    if (part === null) { if (hostEl.getAttribute('data-gos-hover') !== null) hostEl.removeAttribute('data-gos-hover') }
    else if (hostEl.getAttribute('data-gos-hover') !== part) hostEl.setAttribute('data-gos-hover', part)
  }
  if (opt.pointers !== false && typeof hostEl.addEventListener === 'function') {
    const pointOf = (e: PointerEvent | MouseEvent) => pageOf(e.clientX, e.clientY)
    const noGrab = (e: Event): boolean => {
      const t = e.target as (Element & { closest?: (s: string) => Element | null }) | null
      try { return !!t?.closest?.('[data-gos-no-grab]') } catch { return false }
    }
    // A press whose target is inside an element marked `data-gos-handle` (itself or an ancestor, within a node of the scene) is a
    // press on the bar of that node's element, wherever it is in its rectangle; the nearest of handle and no-grab decides.
    // A native control met first (a button, a link, a field: the list of the panels' `NO_DRAG_SELECTOR`) or an element marked `data-gos-no-drag` is no press on the handle.
    const handleOf = (e: Event): string | null => {
      try {
        const host_ = hostEl as unknown as Element
        for (let t = e.target as Element | null | undefined, marked: boolean | null = null; t && t !== host_; t = t.parentNode as Element | null) {
          if (marked === null) {
            if (t.getAttribute?.('data-gos-handle') != null) marked = true
            else if (t.getAttribute?.('data-gos-no-grab') != null) return null
            else if (NO_DRAG_TAGS.has(String(t.tagName ?? '').toLowerCase()) || t.getAttribute?.('data-gos-no-drag') != null) return null
          }
          for (const n of nodes.values()) if (n.el === (t as unknown)) return marked ? n.id : null
        }
      } catch { /* a target that is not an element */ }
      return null
    }
    const hitOf = (point: { x: number; y: number }): SpaceHit | null => { try { return space.hit(point, hitOptions) } catch { return null } }
    const end = (e: PointerEvent) => {
      if (holdsPointer(captureEl, e.pointerId)) releasePointer(captureEl, e.pointerId)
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
      const handle = handleOf(e)
      const hit: SpaceHit | null = handle !== null ? { id: handle, part: 'bar' } : hitOf(point)
      if (!hit || (handle === null && noGrab(e))) return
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
      capturePointer(captureEl, e.pointerId)
      e.preventDefault()
    })
    on('pointermove', (e: PointerEvent) => {
      if (dead) return
      const h = held.get(e.pointerId)
      if (h) { h.grab.move(pointOf(e), { free: e.altKey === true }); return }
      if (held.size > 0 || e.buttons) return
      const handle = handleOf(e)
      if (handle !== null) { hoverNow(hoverOf({ id: handle, part: 'bar' })); return }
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
    // `lostpointercapture` bubbles: an element of the application that held the pointer before the stage took it is not the end of the grab.
    on('lostpointercapture', (e: PointerEvent) => { if (e.target !== hostEl && holdsPointer(captureEl, e.pointerId)) return; cancel(e) })
    on('pointerleave', () => { if (held.size === 0) hoverNow(null) })
    on('dblclick', (e: MouseEvent) => {
      if (dead) return
      const handle = handleOf(e)
      if (handle === null && noGrab(e)) return
      const hit: SpaceHit | null = handle !== null ? { id: handle, part: 'bar' } : hitOf(pointOf(e))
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
