// An in-process link: every screen is a `join()`. For tests, the simulation mode and examples in one page.
// Screens of the same account reach each other (`own`); two accounts only through `bridge(a, b)`.
import { createTransportBase } from './base.ts'
import type { TransportBase } from './base.ts'
import { newPeerId } from './types.ts'
import type { Envelope, Peer, Transport, WireEnvelope } from './types.ts'

export interface MemoryHubOptions {
  /** Queue the envelopes until `flush()` (to test delays, order and loss). Default false: delivered at once. */
  manual?: boolean
  now?: () => number
  maxBytes?: number
  /** Return true to lose an envelope (called once per receiver). */
  drop?: (env: Envelope, to: string) => boolean
}
export interface MemoryJoin {
  name: string
  id?: string
  /** Screens with the same account see each other. Default `''` (everybody together). */
  account?: string
  meta?: Record<string, unknown>
}
export interface MemoryHub {
  join(o: MemoryJoin): Transport
  /** Opens (default) or closes a bridge between two screens of different accounts. */
  bridge(a: string, b: string, open?: boolean): void
  /** Delivers what `manual` queued, in order. Returns how many were delivered. */
  flush(): number
  /** Envelopes waiting for `flush()`. */
  readonly pending: number
  /** Screens on the hub. */
  readonly size: number
}

interface Member { id: string; account: string; base: TransportBase; self: () => Peer }

export function createMemoryHub(opts: MemoryHubOptions = {}): MemoryHub {
  const members = new Map<string, Member>()
  const bridges = new Set<string>()
  const queue: { env: Envelope; to: string }[] = []
  const pair = (a: string, b: string) => (a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`)
  const reach = (a: Member, b: Member): 'own' | 'bridge' | null =>
    a.id === b.id ? null : a.account === b.account ? 'own' : bridges.has(pair(a.id, b.id)) ? 'bridge' : null

  const tellPeers = () => {
    for (const m of [...members.values()]) {
      const list: Peer[] = []
      for (const other of members.values()) {
        const kind = reach(m, other)
        if (kind) list.push({ ...other.self(), kind })
      }
      m.base.setPeers(list)
    }
  }
  const deliver = (env: Envelope, to: string) => {
    if (opts.drop?.(env, to)) return
    members.get(to)?.base.receive(env)
  }
  const post = (from: Member, env: WireEnvelope): boolean => {
    const targets: Member[] = []
    if (Array.isArray(env.to)) {
      // Several chosen peers: the reachable ones get it, the others are skipped; none reachable is an unknown `to`.
      for (const id of env.to) { const t = members.get(id); if (t && reach(from, t)) targets.push(t) }
      if (targets.length === 0) return false
    } else if (env.to !== undefined) {
      const t = members.get(env.to)
      if (!t || !reach(from, t)) return false
      targets.push(t)
    } else for (const other of members.values()) if (reach(from, other)) targets.push(other)
    for (const t of targets) {
      const copy = JSON.parse(JSON.stringify(env)) as Envelope
      if (Array.isArray(env.to)) copy.to = t.id          // the other recipients are not disclosed
      if (opts.manual) queue.push({ env: copy, to: t.id }); else deliver(copy, t.id)
    }
    return true
  }

  return {
    join(o) {
      const id = o.id ?? newPeerId()
      if (members.has(id)) throw new Error(`memory hub: the id "${id}" is already on the hub`)
      const self: Peer = o.meta === undefined ? { id, name: o.name, kind: 'own' } : { id, name: o.name, kind: 'own', meta: o.meta }
      const member: Member = { id, account: o.account ?? '', base: undefined as unknown as TransportBase, self: () => member.base.transport.self }
      member.base = createTransportBase({
        self, now: opts.now, maxBytes: opts.maxBytes,
        post: (env) => post(member, env),
        announce: () => tellPeers(),
        leave: () => {
          members.delete(id)
          for (const key of [...bridges]) if (key.split('\u0000').includes(id)) bridges.delete(key)
          tellPeers()
        },
      })
      members.set(id, member)
      tellPeers()
      return member.base.transport
    },
    bridge(a, b, open = true) {
      if (a === b || !members.has(a) || !members.has(b)) return
      if (open) bridges.add(pair(a, b)); else bridges.delete(pair(a, b))
      tellPeers()
    },
    flush() {
      let n = 0
      while (queue.length > 0) { const q = queue.shift() as { env: Envelope; to: string }; deliver(q.env, q.to); n++ }
      return n
    },
    get pending() { return queue.length },
    get size() { return members.size },
  }
}
