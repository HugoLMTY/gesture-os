// A view moves or is copied to another screen. The core only knows a transport and the objects it is given:
// no DOM, no network. The content is the app's (`register`), the settings, menus and windows are the parts
// given (`os`, `layout`, `panels`): each is captured with `snapshot()` and set back with `restore()`.
import { CHANNEL_HANDOFF } from '../transport/types.ts'
import type { Envelope, Peer, PeerKind, Transport } from '../transport/types.ts'
import { isRefusal } from './refusal.ts'

/** Where a view came through on the target (spatial handoff): the target's own edge and the 0..1 position along it. */
export interface Via { edge: 'left' | 'right' | 'top' | 'bottom'; pos: number }

export type HandoffMode = 'move' | 'copy'

/** `createCommands()`, `createLayout()` / `createLayoutCore()` and `createPanels()` fit as they are. */
export interface Part { snapshot(): unknown; restore(s: unknown): void }

export interface HandoffState {
  v: 1
  kind: string
  content: unknown
  /** `os.snapshot()`; null when no `os` was given. */
  settings: unknown
  layout: unknown
  panels: unknown
  /** The size of the view on the source, when `size` was given. */
  size: { width: number; height: number } | null
}

export interface SerializeContext { mode: HandoffMode; target: Peer }
export interface HydrateContext { mode: HandoffMode; source: Peer; state: HandoffState
  /** The edge the view comes through, when the transfer has one (spatial handoff). No key otherwise. */
  via?: Via }

/** What travels with a view besides its content: the settings (`os`), the menus (`layout`) and the windows (`panels`). */
export type HandoffPart = 'settings' | 'layout' | 'panels'

export interface HandoffView {
  /** What the content is ('doc', 'board'...): a target only receives the kinds it registered. */
  kind: string
  /**
   * The parts that travel with this view. Absent or `true`: all of them. `false`: none, only the content. A list: those.
   * On the source a part not wanted is not captured (`null` in the state, no `snapshot()`); on the target the view
   * registered there decides, and a part it does not want is never restored, whatever the state received holds.
   */
  parts?: boolean | readonly HandoffPart[]
  /** `false`: never the view taken when `view` is omitted (`send`, `copy`, `view()`, `capture`, the commands): name it. */
  implicit?: boolean
  serialize(ctx: SerializeContext): unknown | Promise<unknown>
  hydrate(content: unknown, ctx: HydrateContext): void | Promise<void>
  /** A small image URL (a `data:image/...` of at most 64 KB) shown on the target while the view is dragged to it; read by the spatial controller, not by the core. */
  preview?(): string | null | Promise<string | null>
  /**
   * Source side: the stable code of a refusal, read from the `message` the other screen sent back; it becomes `code` on the
   * failed result and on the source's `transfer` event. Absent, or an unknown message: no `code`.
   */
  refusalCode?(message: string): string | undefined
  /** 'move' only, after the target confirmed. */
  close?(ctx: { target: Peer; id: string }): void
}

export interface IncomingOffer { id: string; mode: HandoffMode; peer: Peer; kind: string; state: HandoffState; via?: Via }

export interface Target {
  id: string
  name: string
  kind: PeerKind
  /** The kinds this screen can send to it (what it accepts, among what is registered here). */
  kinds: string[]
  meta?: Record<string, unknown>
}

export type FailReason = 'no-view' | 'no-target' | 'refused' | 'timeout' | 'cancelled' | 'unsupported-kind' | 'failed' | 'too-big' | 'busy'
export type TransferResult =
  | { ok: true; id: string; mode: HandoffMode }
  | { ok: false; id: string | null; reason: FailReason; message?: string
    /** Why the other screen refused, as a stable code, when the view reads one (`HandoffView.refusalCode`). */
    code?: string }

export type TransferPhase = 'offering' | 'receiving' | 'done' | 'failed' | 'cancelled'
export interface TransferEvent { id: string; role: 'source' | 'target'; mode: HandoffMode; peer: Peer; kind: string; phase: TransferPhase; reason?: FailReason
  /**
   * On a failed transfer, why in words when known: the same string as `TransferResult.message` on the source, and on the
   * target what it said in its nack. Free text meant for the app: it may be a technical string of the library or the text
   * of an error the app threw (`serialize`, `hydrate`); a UI decides whether to show it. No key when there is none.
   */
  message?: string
  /** Source side, on a failed transfer: the stable code of the other screen's refusal, when the view reads one. No key otherwise. */
  code?: string
  via?: Via }
export interface HandoffEvents {
  targets: Target[]
  transfer: TransferEvent
  received: { id: string; mode: HandoffMode; peer: Peer; kind: string; state: HandoffState; via?: Via }
  sent: { id: string; mode: HandoffMode; peer: Peer; kind: string }
}

export interface HandoffOptions {
  transport: Transport
  os?: Part
  layout?: Part
  panels?: Part
  /** Where `handoff.send`, `handoff.copy` and `handoff.cancel` register. Default: `os` when it has `command`. */
  commands?: { command(name: string, handler: (e: any) => boolean | void, opts?: object): () => void }
  /** Default: accept from peers of kind 'own' and 'bridge' (a bridge exists only after both people agreed). Pass your own to ask first. */
  accept?: (offer: IncomingOffer) => boolean | Promise<boolean>
  size?: () => { width: number; height: number }
  /** How long the source waits for the ack. Default 8000. */
  timeoutMs?: number
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (h: unknown) => void
}

export interface Handoff {
  register(key: object, view: HandoffView): () => void
  /**
   * The screens a view can go to. Without `view`: those that accept a kind of a view taken by default (all the kinds
   * registered when no view is). With `view`: those that accept the kind of that registered view.
   */
  targets(view?: object): Target[]
  /** `via` and `id` are for the spatial controller: the edge the view comes through, and the transfer id announced by its live preview. */
  send(target: string, opts?: { mode?: HandoffMode; view?: object; via?: Via; id?: string }): Promise<TransferResult>
  /** The registered view (when `key` is omitted: the only one whose `implicit` is not false), or null. */
  view(key?: object): HandoffView | null
  copy(target: string, opts?: { view?: object }): Promise<TransferResult>
  cancel(id?: string): void
  capture(view?: object, ctx?: Partial<SerializeContext>): Promise<HandoffState>
  apply(state: HandoffState, ctx?: { mode?: HandoffMode; source?: Peer; view?: object }): Promise<void>
  on<K extends keyof HandoffEvents>(type: K, fn: (e: HandoffEvents[K]) => void): () => void
  destroy(): void
}

const REMEMBER = 64            // applied offer ids kept to answer a retry
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const NACK_REASONS: readonly FailReason[] = ['refused', 'unsupported-kind', 'failed', 'too-big', 'busy']
/** A `via` from the network or the caller: edge and position, else dropped (old peers never send one). */
const readVia = (v: unknown): Via | undefined => {
  if (!isRecord(v) || !(v.edge === 'left' || v.edge === 'right' || v.edge === 'top' || v.edge === 'bottom') || typeof v.pos !== 'number' || !Number.isFinite(v.pos)) return undefined
  return { edge: v.edge, pos: Math.min(1, Math.max(0, v.pos)) }
}
const errMessage = (err: unknown) => (err instanceof Error ? err.message : String(err))

const wants = (view: HandoffView, part: HandoffPart): boolean =>
  view.parts === undefined || view.parts === true || (Array.isArray(view.parts) && view.parts.includes(part))

interface Reg { key: object; view: HandoffView }
interface Outgoing {
  id: string; reg: Reg; mode: HandoffMode; peer: Peer; via?: Via
  timer: unknown; done: boolean
  finish(r: TransferResult, phase: 'done' | 'failed' | 'cancelled'): void
  promise: Promise<TransferResult>
}

export function createHandoff(o: HandoffOptions): Handoff {
  const tr = o.transport
  const timeoutMs = o.timeoutMs ?? 8000
  const now = o.now ?? (() => Date.now())
  const setTimer = o.setTimer ?? ((fn, ms) => setTimeout(fn, ms))
  const clearTimer = o.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>))
  const accept = o.accept ?? ((offer) => offer.peer.kind === 'own' || offer.peer.kind === 'bridge')
  const views = new Map<object, Reg>()
  const out = new Map<string, Outgoing>()                 // by transfer id
  const known = new Map<string, string[]>()               // peer id -> kinds it said in its hello
  const announced = new Set<string>()                     // peers that were told our kinds
  const applied = new Map<string, true>()                 // offer ids applied (bounded, oldest first)
  const applying = new Set<string>()                      // offers being accepted or hydrated
  const cancelled = new Set<string>()                     // offers the source cancelled
  const listeners = new Map<keyof HandoffEvents, Set<(e: never) => void>>()
  const unsubs: (() => void)[] = []
  let targetList: Target[] = []                           // the default list: `targets()`
  let allTargets: Target[] = []                           // every screen that shares a kind with this one
  let sentKinds = ''
  let counter = 0
  let destroyed = false

  const emit = <K extends keyof HandoffEvents>(type: K, e: HandoffEvents[K]) => {
    for (const fn of [...(listeners.get(type) ?? [])]) { try { (fn as (e: HandoffEvents[K]) => void)(e) } catch (err) { console.error(err) } }
  }
  const myKinds = (): string[] => [...new Set([...views.values()].map((r) => r.view.kind))]
  const peerOf = (id: string): Peer | undefined => tr.peers().find((p) => p.id === id)

  // ---- targets and hellos ----
  /** The kinds the default list is made of: those of the views taken by default, or all of them when there is none. */
  const usualKinds = (): string[] => {
    const usual = [...views.values()].filter((r) => r.view.implicit !== false)
    return usual.length === 0 ? myKinds() : [...new Set(usual.map((r) => r.view.kind))]
  }
  const refreshTargets = () => {
    const mine = myKinds()
    const next: Target[] = []
    for (const p of tr.peers()) {
      const theirs = known.get(p.id)
      if (!theirs) continue                                // never said hello: not a target
      const kinds = theirs.filter((k) => mine.includes(k))
      if (kinds.length === 0) continue
      next.push(p.meta === undefined ? { id: p.id, name: p.name, kind: p.kind, kinds } : { id: p.id, name: p.name, kind: p.kind, kinds, meta: p.meta })
    }
    const usual = usualKinds()
    const list = next.filter((t) => t.kinds.some((k) => usual.includes(k)))
    // The event goes out when any screen changed, also one that only takes a kind named by `view`: `targets(view)` is read again then.
    const same = JSON.stringify(list) === JSON.stringify(targetList)
    if (same && JSON.stringify(next) === JSON.stringify(allTargets)) return
    allTargets = next
    if (!same) targetList = list
    emit('targets', targetList)
  }
  // `ask` wants an answer even from a screen that knows us: a page reloaded within the link's resume window keeps its peer id,
  // so the others see no new peer and would not answer on their own. An answer never asks back (no storm).
  const hello = (to?: string, ask = false) => {
    const body = ask ? { kinds: myKinds(), ask: true } : { kinds: myKinds() }
    const msg = { channel: CHANNEL_HANDOFF, type: 'hello', body }
    if (to === undefined) { tr.send(msg); for (const p of tr.peers()) announced.add(p.id) }
    else { tr.send({ ...msg, to }); announced.add(to) }
  }

  // ---- source side ----
  const resultFail = (id: string | null, reason: FailReason, message?: string): TransferResult =>
    message === undefined ? { ok: false, id, reason } : { ok: false, id, reason, message }

  const resolveView = (key?: object): Reg | TransferResult => {
    if (key !== undefined) return views.get(key) ?? resultFail(null, 'no-view', 'that view is not registered')
    const usual = [...views.values()].filter((r) => r.view.implicit !== false)
    if (usual.length === 1) return usual[0]
    return resultFail(null, 'no-view', views.size === 0 ? 'no view is registered'
      : usual.length === 0 ? 'no registered view is taken by default: pass `view`' : 'several views are registered: pass `view`')
  }

  /** Everything that can be refused at once is refused here, so a command knows if a transfer started. */
  const begin = (targetId: string, opts: { mode?: HandoffMode; view?: object; via?: Via; id?: string } = {}): { promise: Promise<TransferResult> } | { fail: TransferResult } => {
    if (destroyed) return { fail: resultFail(null, 'cancelled', 'destroyed') }
    const reg = resolveView(opts.view)
    if (!('view' in reg)) return { fail: reg }
    const peer = peerOf(targetId)
    const theirs = known.get(targetId)
    if (!peer || !theirs) return { fail: resultFail(null, 'no-target', 'that screen is not a target') }
    if (!theirs.includes(reg.view.kind)) return { fail: resultFail(null, 'unsupported-kind', `that screen does not accept "${reg.view.kind}"`) }
    for (const t of out.values()) if (t.reg === reg) return { fail: resultFail(t.id, 'busy', 'this view is already being sent') }
    const mode: HandoffMode = opts.mode === 'copy' ? 'copy' : 'move'
    const given = typeof opts.id === 'string' && opts.id !== '' && opts.id.length <= 128 && !out.has(opts.id) ? opts.id : undefined
    const id = given ?? `${tr.self.id.slice(0, 8)}-${now().toString(36)}-${(counter++).toString(36)}`
    const via = readVia(opts.via)
    let resolve!: (r: TransferResult) => void
    const promise = new Promise<TransferResult>((r) => { resolve = r })
    const t: Outgoing = {
      id, reg, mode, peer, via, timer: undefined, done: false, promise,
      finish(r, phase) {
        if (t.done) return
        t.done = true
        if (t.timer !== undefined) clearTimer(t.timer)
        out.delete(id)
        emit('transfer', r.ok ? { id, role: 'source', mode, peer, kind: reg.view.kind, phase }
          : { id, role: 'source', mode, peer, kind: reg.view.kind, phase, reason: r.reason, ...(r.message === undefined ? {} : { message: r.message }), ...(r.code === undefined ? {} : { code: r.code }) })
        resolve(r)
      },
    }
    out.set(id, t)
    emit('transfer', { id, role: 'source', mode, peer, kind: reg.view.kind, phase: 'offering' })
    void run(t)
    return { promise }
  }

  const sendCancel = (t: Outgoing) => { tr.send({ channel: CHANNEL_HANDOFF, type: 'cancel', to: t.peer.id, body: { id: t.id } }) }

  const run = async (t: Outgoing) => {
    let state: HandoffState
    try { state = await captureReg(t.reg, { mode: t.mode, target: t.peer }) }
    catch (err) { console.error(err); t.finish(resultFail(t.id, 'failed', errMessage(err)), 'failed'); return }
    if (t.done) return                                     // cancelled while serializing
    // The timer starts before the send: a synchronous link can deliver the ack inside `send`.
    // Giving up is told to the target, as by `cancel()`: an answer given there afterwards (a person asked) applies nothing.
    t.timer = setTimer(() => { sendCancel(t); t.finish(resultFail(t.id, 'timeout', `no answer in ${timeoutMs} ms`), 'failed') }, timeoutMs)
    const ok = tr.send({ channel: CHANNEL_HANDOFF, type: 'offer', to: t.peer.id, body: t.via ? { id: t.id, mode: t.mode, state, via: t.via } : { id: t.id, mode: t.mode, state } })
    if (!ok) {
      if (!peerOf(t.peer.id)) t.finish(resultFail(t.id, 'no-target', 'the screen left'), 'failed')
      else if (tr.status === 'closed') t.finish(resultFail(t.id, 'failed', 'the transport is closed'), 'failed')
      else t.finish(resultFail(t.id, 'too-big', 'the transport refused the message (too big, or not JSON)'), 'failed')
      return
    }
  }

  const onAck = (from: string, body: Record<string, unknown>) => {
    const t = typeof body.id === 'string' ? out.get(body.id) : undefined
    if (!t || t.peer.id !== from) return                   // late (after a timeout or a cancel) or not for us: ignored
    if (t.mode === 'move') { try { t.reg.view.close?.({ target: t.peer, id: t.id }) } catch (err) { console.error(err) } }
    emit('sent', { id: t.id, mode: t.mode, peer: t.peer, kind: t.reg.view.kind })
    t.finish({ ok: true, id: t.id, mode: t.mode }, 'done')
  }
  const onNack = (from: string, body: Record<string, unknown>) => {
    const t = typeof body.id === 'string' ? out.get(body.id) : undefined
    if (!t || t.peer.id !== from) return
    const reason = NACK_REASONS.find((r) => r === body.reason) ?? 'failed'
    const message = typeof body.message === 'string' ? body.message : undefined
    let code: unknown
    if (message !== undefined) { try { code = t.reg.view.refusalCode?.(message) } catch (err) { console.error(err) } }
    const fail = resultFail(t.id, reason, message)
    t.finish(typeof code === 'string' && !fail.ok ? { ...fail, code } : fail, 'failed')
  }

  // ---- capture and apply ----
  const captureReg = async (reg: Reg, ctx: SerializeContext): Promise<HandoffState> => {
    const content = await reg.view.serialize(ctx)
    let size: HandoffState['size'] = null
    if (o.size) { try { size = o.size() ?? null } catch (err) { console.error(err) } }
    return {
      v: 1, kind: reg.view.kind, content: content === undefined ? null : content,
      settings: o.os && wants(reg.view, 'settings') ? o.os.snapshot() : null,
      layout: o.layout && wants(reg.view, 'layout') ? o.layout.snapshot() : null,
      panels: o.panels && wants(reg.view, 'panels') ? o.panels.snapshot() : null,
      size,
    }
  }
  const applyReg = async (reg: Reg, state: HandoffState, mode: HandoffMode, source: Peer, via?: Via) => {
    // The content first: what it creates (elements, panels) must exist before the parts are set.
    await reg.view.hydrate(state.content, via ? { mode, source, state, via } : { mode, source, state })
    if (o.os && state.settings != null && wants(reg.view, 'settings')) o.os.restore(state.settings)
    if (o.layout && state.layout != null && wants(reg.view, 'layout')) o.layout.restore(state.layout)
    if (o.panels && state.panels != null && wants(reg.view, 'panels')) o.panels.restore(state.panels)
  }
  const regForKind = (kind: string): Reg | undefined => [...views.values()].find((r) => r.view.kind === kind)

  // ---- target side ----
  const isState = (s: unknown): s is HandoffState => isRecord(s) && typeof s.kind === 'string' && s.kind !== ''
  const reply = (to: string, type: 'ack' | 'nack', body: Record<string, unknown>) => { tr.send({ channel: CHANNEL_HANDOFF, type, to, body }) }

  const onOffer = async (from: string, body: Record<string, unknown>) => {
    const { id, mode, state } = body
    const via = readVia(body.via)
    if (typeof id !== 'string' || id === '' || (mode !== 'move' && mode !== 'copy') || !isRecord(state)) return
    if (applied.has(id)) { reply(from, 'ack', { id }); return }   // a retry: confirmed again, applied once
    if (applying.has(id) || cancelled.has(id)) return
    const nack = (reason: FailReason, message?: string) => reply(from, 'nack', message === undefined ? { id, reason } : { id, reason, message })
    if (state.v !== 1 || !isState(state)) { nack('failed', 'unsupported state version'); return }
    const peer = peerOf(from)
    const reg = regForKind(state.kind)
    if (!peer) { nack('refused'); return }
    if (!reg) { nack('unsupported-kind', `"${state.kind}" is not registered here`); return }
    applying.add(id)
    const event = (phase: TransferPhase, reason?: FailReason, message?: string) =>
      emit('transfer', { id, role: 'target', mode, peer, kind: state.kind, phase, ...(reason === undefined ? {} : { reason }), ...(message === undefined ? {} : { message }), ...(via ? { via } : {}) })
    try {
      let allowed = false
      try { allowed = !!(await accept(via ? { id, mode, peer, kind: state.kind, state, via } : { id, mode, peer, kind: state.kind, state })) } catch (err) { console.error(err) }
      if (cancelled.has(id) || destroyed) { return }       // the source gave up before anything was applied
      if (!allowed) { nack('refused'); event('failed', 'refused'); return }
      event('receiving')
      try { await applyReg(reg, state, mode, peer, via) }
      catch (err) { if (!isRefusal(err)) console.error(err); const message = errMessage(err); nack('failed', message); event('failed', 'failed', message); return }
      applied.set(id, true)
      if (applied.size > REMEMBER) applied.delete(applied.keys().next().value as string)
      reply(from, 'ack', { id })
      event('done')
      emit('received', via ? { id, mode, peer, kind: state.kind, state, via } : { id, mode, peer, kind: state.kind, state })
    } finally { applying.delete(id) }
  }
  const onCancel = (from: string, body: Record<string, unknown>) => {
    if (typeof body.id !== 'string' || applied.has(body.id)) return   // already applied: it stays
    cancelled.add(body.id)
    if (cancelled.size > REMEMBER) cancelled.delete(cancelled.values().next().value as string)
  }
  const onHello = (from: string, body: Record<string, unknown>) => {
    if (!Array.isArray(body.kinds) || !peerOf(from)) return
    const first = !known.has(from)
    known.set(from, body.kinds.filter((k): k is string => typeof k === 'string'))
    // Answer a peer we had not heard from: it may have opened after our hello. One that is known is only answered when it
    // asks (it started again under the same id and lost what it knew); the answer does not ask, so there is no storm.
    if (first || body.ask === true) hello(from)
    refreshTargets()
  }

  unsubs.push(tr.on(CHANNEL_HANDOFF, (env: Envelope) => {
    if (destroyed || !isRecord(env.body)) return
    switch (env.type) {
      case 'hello': onHello(env.from, env.body); break
      case 'offer': void onOffer(env.from, env.body).catch((err) => console.error(err)); break
      case 'ack': onAck(env.from, env.body); break
      case 'nack': onNack(env.from, env.body); break
      case 'cancel': onCancel(env.from, env.body); break
      default: break                                       // a newer version's message: ignored
    }
  }))
  unsubs.push(tr.onPeers((peers) => {
    const ids = new Set(peers.map((p) => p.id))
    for (const id of [...known.keys()]) if (!ids.has(id)) known.delete(id)
    for (const id of [...announced]) if (!ids.has(id)) announced.delete(id)
    for (const t of [...out.values()]) if (!ids.has(t.peer.id)) t.finish(resultFail(t.id, 'no-target', 'the screen left'), 'failed')
    for (const p of peers) if (!announced.has(p.id)) hello(p.id, !known.has(p.id))
    refreshTargets()
  }))
  sentKinds = JSON.stringify(myKinds())
  hello(undefined, true)

  // ---- commands ----
  const cmds = o.commands ?? (o.os && typeof (o.os as { command?: unknown }).command === 'function' ? (o.os as unknown as NonNullable<HandoffOptions['commands']>) : undefined)
  if (cmds) {
    const start = (e: { args?: Record<string, unknown> }, mode: HandoffMode | undefined): boolean => {
      const args = e?.args ?? {}
      const to = typeof args.to === 'string' ? args.to : targetList.length === 1 ? targetList[0].id : undefined
      if (to === undefined) return false
      const m = mode ?? (args.mode === 'copy' ? 'copy' : 'move')
      const r = begin(to, { mode: m })
      if ('fail' in r) return false
      void r.promise
      return true
    }
    unsubs.push(cmds.command('handoff.send', (e) => start(e, undefined)))
    unsubs.push(cmds.command('handoff.copy', (e) => start(e, 'copy')))
    unsubs.push(cmds.command('handoff.cancel', () => { const had = out.size > 0; api.cancel(); return had }))
  }

  const api: Handoff = {
    register(key, view) {
      if (!view || typeof view.kind !== 'string' || view.kind === '') throw new TypeError('handoff.register: a view needs a kind')
      const reg: Reg = { key, view }
      views.set(key, reg)
      kindsChanged()
      return () => { if (views.get(key) === reg) { views.delete(key); kindsChanged() } }
    },
    targets: (view) => {
      if (view === undefined) return targetList
      const reg = views.get(view)
      return reg ? allTargets.filter((t) => t.kinds.includes(reg.view.kind)) : []
    },
    view: (key) => { const r = resolveView(key); return 'view' in r ? r.view : null },
    send: (target, opts) => { const r = begin(target, opts); return 'fail' in r ? Promise.resolve(r.fail) : r.promise },
    copy: (target, opts) => api.send(target, { ...opts, mode: 'copy' }),
    cancel(id) {
      for (const t of [...out.values()]) {
        if (id !== undefined && t.id !== id) continue
        sendCancel(t)
        t.finish(resultFail(t.id, 'cancelled'), 'cancelled')
      }
    },
    async capture(view, ctx) {
      const reg = resolveView(view)
      if (!('view' in reg)) throw new Error(reg.ok ? 'no view' : reg.message ?? reg.reason)
      return captureReg(reg, { mode: ctx?.mode ?? 'copy', target: ctx?.target ?? tr.self })
    },
    async apply(state, ctx = {}) {
      if (!isState(state)) throw new TypeError('handoff.apply: not a state')
      const reg = ctx.view !== undefined ? views.get(ctx.view) : regForKind(state.kind)
      if (!reg) throw new Error(`no view registered for "${state.kind}"`)
      await applyReg(reg, state, ctx.mode ?? 'copy', ctx.source ?? tr.self)
    },
    on(type, fn) {
      let set = listeners.get(type)
      if (!set) listeners.set(type, (set = new Set()))
      set.add(fn as (e: never) => void)
      return () => { set?.delete(fn as (e: never) => void) }
    },
    destroy() {
      if (destroyed) return
      api.cancel()
      destroyed = true
      for (const u of unsubs) { try { u() } catch (err) { console.error(err) } }
      unsubs.length = 0
      listeners.clear(); views.clear(); known.clear(); announced.clear()
      targetList = []
      allTargets = []
    },
  }
  function kindsChanged() {
    const next = JSON.stringify(myKinds())
    if (next !== sentKinds) { sentKinds = next; hello() }
    refreshTargets()
  }
  return api
}
