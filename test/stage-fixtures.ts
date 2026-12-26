// A fake DOM with just what the default renderers of the grid and the home use.
type Fn = (ev: any) => void

export class FakeEl {
  listeners = new Map<string, Set<Fn>>()
  attrs = new Map<string, string>()
  style: Record<string, string> = {}
  children: FakeEl[] = []
  parentNode: FakeEl | null = null
  textContent = ''
  clientWidth = 0
  clientHeight = 0
  rect = { left: 0, top: 0, width: 0, height: 0 }
  tag: string
  ownerDocument: unknown
  constructor(tag = 'div', doc?: unknown) { this.tag = tag; this.ownerDocument = doc }
  get parentElement() { return this.parentNode }
  get firstChild(): FakeEl | null { return this.children[0] ?? null }
  appendChild(c: FakeEl) { c.parentNode = this; this.children.push(c); return c }
  insertBefore(c: FakeEl, ref: FakeEl | null) {
    c.parentNode?.removeChild(c)          // a node is in one place: inserting it moves it
    c.parentNode = this
    const i = ref ? this.children.indexOf(ref) : -1
    this.children.splice(i < 0 ? this.children.length : i, 0, c)
    return c
  }
  removeChild(c: FakeEl) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c }
  setAttribute(n: string, v: string) { this.attrs.set(n, v) }
  getAttribute(n: string) { return this.attrs.get(n) ?? null }
  hasAttribute(n: string) { return this.attrs.has(n) }
  removeAttribute(n: string) { this.attrs.delete(n) }
  contains(n: unknown) { for (let x = n as FakeEl | null; x; x = x.parentNode) if (x === this) return true; return false }
  closest(sel: string): FakeEl | null {
    const parts = sel.split(',').map((s) => s.trim())
    for (let x: FakeEl | null = this; x; x = x.parentNode) if (parts.some((p) => (p.startsWith('[') ? x!.attrs.has(p.slice(1, -1)) : x!.tag === p))) return x
    return null
  }
  addEventListener(t: string, fn: Fn) { (this.listeners.get(t) ?? this.listeners.set(t, new Set()).get(t)!).add(fn) }
  removeEventListener(t: string, fn: Fn) { this.listeners.get(t)?.delete(fn) }
  count() { return [...this.listeners.values()].reduce((n, s) => n + s.size, 0) }
  setPointerCapture() { /* nothing */ }
  releasePointerCapture() { /* nothing */ }
  getBoundingClientRect() { return this.rect }
  /** Bubbles, like a real event. */
  dispatch(type: string, props: Record<string, unknown> = {}) {
    let stopped = false
    const ev: any = {
      type, target: this, defaultPrevented: false,
      pointerId: 1, pointerType: 'mouse', button: 0, isPrimary: true, clientX: 0, clientY: 0,
      shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, key: '',
      stopPropagation() { stopped = true },
      preventDefault() { ev.defaultPrevented = true },
      ...props,
    }
    for (let x: FakeEl | null = this; x && !stopped; x = x.parentNode) {
      ev.currentTarget = x
      for (const fn of [...(x.listeners.get(type) ?? [])]) fn(ev)
    }
    return ev
  }
}

export class FakeObserver {
  static all: FakeObserver[] = []
  watched = new Set<unknown>()
  disconnected = false
  cb: (entries: { target: unknown }[]) => void
  constructor(cb: (entries: { target: unknown }[]) => void) { this.cb = cb; FakeObserver.all.push(this) }
  observe(el: unknown) { this.watched.add(el) }
  unobserve(el: unknown) { this.watched.delete(el) }
  disconnect() { this.disconnected = true; this.watched.clear() }
  static fire(el: unknown) { for (const o of FakeObserver.all) if (o.watched.has(el)) o.cb([{ target: el }]) }
}

/** A document whose elements take `size` as their own, and a window with the fake observer. */
export function fakeDom(size: { width: number; height: number } = { width: 0, height: 0 }) {
  FakeObserver.all = []
  const doc = {
    createElement: (tag: string) => {
      const el = new FakeEl(tag, doc)
      el.clientWidth = size.width
      el.clientHeight = size.height
      return el
    },
  }
  const host = new FakeEl('div', doc)
  const win: any = new FakeEl('window', doc)
  win.document = doc
  win.ResizeObserver = FakeObserver
  return { doc, host, win, size }
}
