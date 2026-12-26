// Two fake screens wired to each other in memory, so `?spatial=1` shows both sides of a drag to a screen edge without
// gesture-os/handoff. Each device has a fake `spatial` (the controller) and a fake `handoff`; dragging on one makes the
// other one see an incoming card, releasing sends, the other one receives (with `via`, the point of passage).
import type { AimLike, DoneEventLike, EdgeLike, HandoffLike, HandoffSpatialLike, IncomingLike, PairingEventLike, PairingProposalLike, ReceivedEventLike, TargetLike, TransferResultLike } from 'mastok/handoff'

const OPPOSITE: Record<EdgeLike, EdgeLike> = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' }
const ZONE = 110     // px from an edge where the aim starts

type Fn = (v: never) => void
const emitter = () => {
  const sets = new Map<string, Set<Fn>>()
  return {
    on(type: string, fn: Fn) {
      const set = sets.get(type) ?? new Set<Fn>()
      sets.set(type, set)
      set.add(fn)
      return () => { set.delete(fn) }
    },
    emit(type: string, v?: unknown) { sets.get(type)?.forEach((f) => (f as (x: unknown) => void)(v)) },
  }
}

/** A thumbnail of the demo view, as a `data:image` URL (what a sender makes of its view). */
export const thumbnail = (title: string, hue: number): string => {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240">` +
    `<rect width="320" height="240" fill="hsl(${hue} 30% 96%)"/><rect x="20" y="22" width="150" height="16" rx="6" fill="hsl(${hue} 60% 45%)"/>` +
    `<rect x="20" y="58" width="280" height="10" rx="5" fill="hsl(${hue} 20% 80%)"/><rect x="20" y="78" width="240" height="10" rx="5" fill="hsl(${hue} 20% 80%)"/>` +
    `<rect x="20" y="110" width="130" height="100" rx="10" fill="hsl(${hue + 40} 70% 70%)"/><rect x="170" y="110" width="130" height="100" rx="10" fill="hsl(${hue - 40} 70% 72%)"/>` +
    `<title>${title}</title></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

const PAIR_TTL = 15000    // the library's `pairTtl`

export interface FakeDevice {
  id: string
  name: string
  spatial: HandoffSpatialLike & {
    setIncoming(i: IncomingLike | null): void
    // the pairing members of `HandoffSpatial` (a FAKE: nothing is placed anywhere, the answer only ends the proposal)
    readonly pairing: PairingProposalLike | null
    acceptPairing(id: string): boolean
    declinePairing(id: string): boolean
    entered(e: { edge: EdgeLike; pos: number }): boolean
    screens(): { device: string; peer: string | null; name: string; placed: null; self: boolean; desktop: null }[]
    emitPairing(e: PairingEventLike): void
  }
  /** Plays the "pairing by dragging across" gesture of the real library: A's drag leaves through `side`, then B is entered. */
  simulatePairing(opts?: { side?: EdgeLike; moves?: boolean }): void
  handoff: HandoffLike
  /** The edge of this screen that touches the other one. */
  edge: EdgeLike
}

export function createDevicePair(
  a: { id: string; name: string; edge: EdgeLike; host: () => HTMLElement | null; image: string },
  b: { id: string; name: string; edge: EdgeLike; host: () => HTMLElement | null; image: string },
): [FakeDevice, FakeDevice] {
  // one proposal shared by both fakes, like the one the two real controllers agree on
  const pairing: { current: PairingProposalLike | null; timer: ReturnType<typeof setTimeout> | null } = { current: null, timer: null }
  const endPairing = (phase: 'accepted' | 'declined' | 'expired', id: string): boolean => {
    const p = pairing.current
    if (!p || p.id !== id) return false
    pairing.current = null
    if (pairing.timer !== null) { clearTimeout(pairing.timer); pairing.timer = null }
    da.spatial.emitPairing({ phase, ...p })
    db.spatial.emitPairing({ phase, ...p })
    return true
  }
  const mk = (me: typeof a, other: () => FakeDevice, mine: () => FakeDevice) => {
    const sp = emitter()
    const ho = emitter()
    let drag: { mode: 'move' | 'copy'; last: { x: number; y: number; t: number }; v: { x: number; y: number }; aim: AimLike | null } | null = null
    let n = 0

    const size = () => {
      const el = me.host()
      return { w: el?.clientWidth || 800, h: el?.clientHeight || 600 }
    }
    const compute = (at: { x: number; y: number }, mode: 'move' | 'copy'): AimLike => {
      const { w, h } = size()
      const dist: Record<EdgeLike, number> = { left: at.x, right: w - at.x, top: at.y, bottom: h - at.y }
      let edge: EdgeLike | null = null
      let best = ZONE
      for (const e of ['left', 'right', 'top', 'bottom'] as EdgeLike[]) if (dist[e] < best) { best = dist[e]; edge = e }
      const pos = edge === 'left' || edge === 'right' ? at.y / h : at.x / w
      const target = edge === me.edge ? { device: other().id, peer: other().id, name: other().name } : null
      return {
        at: { ...at }, edge, pos: Math.min(1, Math.max(0, pos)), progress: edge ? Math.min(1, Math.max(0, 1 - best / ZONE)) : 0,
        target, mode, velocity: { ...(drag?.v ?? { x: 0, y: 0 }) },
      }
    }
    const publish = (aim: AimLike) => {
      if (drag) drag.aim = aim
      sp.emit('aim', aim)
      const far = other().spatial
      if (aim.edge && aim.target && aim.progress > 0) {
        far.setIncoming({ id: `i${n}`, from: { peer: me.id, name: me.name }, edge: OPPOSITE[aim.edge], pos: aim.pos, progress: aim.progress, mode: aim.mode, kind: 'board', image: me.image })
      } else far.setIncoming(null)
    }
    const track = (at: { x: number; y: number }) => {
      if (!drag) return
      const t = performance.now()
      const dt = Math.max(1, t - drag.last.t)
      drag.v = { x: drag.v.x * 0.6 + ((at.x - drag.last.x) / dt) * 0.4, y: drag.v.y * 0.6 + ((at.y - drag.last.y) / dt) * 0.4 }
      drag.last = { ...at, t }
    }

    // `send` takes the `via` the real controller passes (the point of passage on the target's edge)
    const sendVia = async (target: string, opts?: { mode?: 'move' | 'copy'; via?: { edge: EdgeLike; pos: number } }): Promise<TransferResultLike> => {
        const mode = opts?.mode ?? 'move'
        const id = `t${++n}`
        const peer = { id: other().id, name: other().name, kind: 'own' }
        ho.emit('transfer', { id, role: 'source', mode, peer, kind: 'board', phase: 'offering' })
        await new Promise((r) => setTimeout(r, 260))
        ho.emit('transfer', { id, role: 'source', mode, peer, kind: 'board', phase: 'done' })
        ho.emit('sent', { id, mode, peer, kind: 'board' } satisfies DoneEventLike)
        const received: ReceivedEventLike = { id, mode, peer: { id: me.id, name: me.name, kind: 'own' }, kind: 'board', ...(opts?.via ? { via: opts.via } : {}) }
        ;(other().handoff as unknown as { __receive(e: ReceivedEventLike): void }).__receive(received)
        void target
        return { ok: true, id, mode }
    }
    const handoff = {
      targets: (): TargetLike[] => [{ id: other().id, name: other().name, kind: 'own', kinds: ['board'], meta: { form: 'desktop' } }],
      send: sendVia,
      cancel() {},
      on: ho.on,
      __receive(e: ReceivedEventLike) { ho.emit('received', e) },
    } as unknown as HandoffLike

    const spatial: FakeDevice['spatial'] = {
      get pairing() { return pairing.current },
      acceptPairing: (id) => endPairing('accepted', id),
      declinePairing: (id) => endPairing('declined', id),
      entered: () => false,
      screens: () => [
        { device: me.id, peer: me.id, name: me.name, placed: null, self: true, desktop: null },
        { device: other().id, peer: other().id, name: other().name, placed: null, self: false, desktop: null },
      ],
      emitPairing: (e) => sp.emit('pairing', e),
      start(at, opts) {
        drag = { mode: opts?.mode ?? 'move', last: { ...at, t: performance.now() }, v: { x: 0, y: 0 }, aim: null }
        publish(compute(at, drag.mode))
        return true
      },
      move(at, opts) {
        if (!drag) return
        if (opts?.mode) drag.mode = opts.mode
        track(at)
        publish(compute(at, drag.mode))
      },
      async end(at) {
        if (!drag) return null
        if (at) { track(at); drag.aim = compute(at, drag.mode) }
        const aim = drag.aim!
        const v = drag.v
        const toward = (aim.edge === 'right' ? v.x : aim.edge === 'left' ? -v.x : aim.edge === 'bottom' ? v.y : -v.y) >= 0.9
        const go = aim.edge === me.edge && aim.target !== null && (aim.progress >= 0.5 || toward)
        drag = null
        let result: TransferResultLike | null = null
        if (go) result = await sendVia(other().id, { mode: aim.mode, via: { edge: OPPOSITE[me.edge], pos: aim.pos } })
        other().spatial.setIncoming(null)
        sp.emit('aim', null)
        sp.emit('drop', { result, aim, velocity: v })
        return result
      },
      cancel() {
        if (!drag) return
        drag = null
        other().spatial.setIncoming(null)
        sp.emit('aim', null)
      },
      get aim() { return drag?.aim ?? null },
      neighbours: () => [{ device: other().id, edge: me.edge, from: 0, to: 1, peer: other().id, name: other().name }],
      on: sp.on as never,
      setIncoming(i) { sp.emit('incoming', i) },
    }
    const simulatePairing: FakeDevice['simulatePairing'] = (o = {}) => {
      const side = o.side ?? 'right'
      // A is 300 x 200 mm; B is 240 x 200 mm beside it, a landscape tablet under it
      const a0 = { x: 0, y: 0, width: 300, height: 200 }
      const b0 = side === 'right' ? { x: 300, y: 0, width: 240, height: 200 }
        : side === 'left' ? { x: -240, y: 0, width: 240, height: 200 }
        : side === 'bottom' ? { x: 30, y: 200, width: 240, height: 160 }
        : { x: 30, y: -160, width: 240, height: 160 }
      const proposal: PairingProposalLike = {
        id: `pair${++n}`,
        from: { device: me.id, peer: me.id, name: me.name },
        to: { device: other().id, peer: other().id, name: other().name },
        edge: side,
        entryEdge: OPPOSITE[side],
        rects: { [me.id]: a0, [other().id]: b0 },
        moves: o.moves ? other().id : null,
      }
      if (pairing.timer !== null) clearTimeout(pairing.timer)
      sp.emit('pairing', { phase: 'exit', id: proposal.id, edge: side, pos: 0.5 } satisfies PairingEventLike)
      // the pointer comes in through B's edge a moment later
      setTimeout(() => {
        pairing.current = proposal
        mine().spatial.emitPairing({ phase: 'proposed', ...proposal })
        other().spatial.emitPairing({ phase: 'proposed', ...proposal })
        pairing.timer = setTimeout(() => endPairing('expired', proposal.id), PAIR_TTL)
      }, 900)
    }
    return { id: me.id, name: me.name, spatial, handoff, edge: me.edge, simulatePairing } satisfies FakeDevice
  }
  let da!: FakeDevice
  let db!: FakeDevice
  da = mk(a, () => db, () => da)
  db = mk(b, () => da, () => db)
  return [da, db]
}
