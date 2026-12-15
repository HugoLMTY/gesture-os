// Fakes shared by the handoff tests: a view, a part, a manual timer.
import { createHandoff } from '../src/handoff/core.ts'
import type { Handoff, HandoffOptions, HandoffState, HandoffView, Part } from '../src/handoff/core.ts'
import type { MemoryHub } from '../src/transport/memory.ts'

export function fakeTimers() {
  let n = 0
  const pending = new Map<number, () => void>()
  return {
    setTimer: (fn: () => void) => { pending.set(++n, fn); return n },
    clearTimer: (h: unknown) => { pending.delete(h as number) },
    /** Fires every pending timer (the timeout of each wait). */
    fire() { const fns = [...pending.values()]; pending.clear(); for (const f of fns) f() },
    get size() { return pending.size },
  }
}

export interface FakeView {
  view: HandoffView
  content: { value: unknown }
  log: string[]
  closed: unknown[]
}
export function fakeView(kind: string, content: unknown, log: string[] = [], extra: Partial<HandoffView> = {}): FakeView {
  const box = { value: content }
  const closed: unknown[] = []
  const view: HandoffView = {
    kind,
    serialize: () => { log.push('serialize'); return box.value },
    hydrate: (c) => { log.push('hydrate'); box.value = c },
    close: (ctx) => { log.push('close'); closed.push(ctx) },
    ...extra,
  }
  return { view, content: box, log, closed }
}

export function fakePart(name: string, initial: unknown, log: string[]): Part & { value: unknown } {
  const p = {
    value: initial,
    snapshot: () => { log.push(`snapshot:${name}`); return p.value },
    restore: (s: unknown) => { log.push(`restore:${name}`); p.value = s },
  }
  return p
}

export interface Screen { h: Handoff; key: object; v: FakeView; id: string }
export function screen(hub: MemoryHub, id: string, kind: string | null, content: unknown, opts: Partial<HandoffOptions> = {}, name = id): Screen {
  const transport = hub.join({ id, name })
  const h = createHandoff({ transport, ...opts })
  const key = {}
  const v = fakeView(kind ?? 'x', content)
  if (kind !== null) h.register(key, v.view)
  return { h, key, v, id }
}
export type { HandoffState }
