// Scripted participants for demos and tests without a second device: each one joins a memory hub with its own
// transport and a real `createPresence`, then plays its steps at the times given. Time is injected, so a test steps it by hand.
import { CHANNEL_PRESENCE } from '../transport/types.ts'
import type { MemoryHub } from '../transport/memory.ts'
import type { Transport } from '../transport/types.ts'
import { createPresence } from './core.ts'
import type { Cursor, Presence, Role } from './core.ts'
import type { Peer } from '../transport/types.ts'

export type SimAction =
  | { cursor: Cursor | null }
  | { view: unknown }
  | { op: [type: string, body?: unknown] }
  | { setting: [name: string, value: number | boolean | string] }
  | { follow: string | null }
  | { leave: true }
/** `at`: ms from the start of the run (of each lap, with `loop`). */
export type SimStep = { at: number } & SimAction

export interface SimParticipant {
  name: string
  /** Peer id on the hub. Default: a random one. */
  id?: string
  color?: string
  role?: Role
  owner?: boolean
  /** Screens with the same account see each other (the hub's rule). Default: the same as everybody. */
  account?: string
  /** Who this participant lets in (`PresenceOptions.audience`). Default: its own account's screens, so a scripted participant of another account is not heard by default. */
  audience?: (peer: Peer) => boolean
  steps: SimStep[]
  /** Starts again after the last step (a participant that left joins again). */
  loop?: boolean
}
export interface SimulationOptions {
  hub: MemoryHub
  session?: string
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (h: unknown) => void
  participants: SimParticipant[]
}
export interface Simulation {
  start(): void
  /** Everybody leaves, nothing more is played. */
  stop(): void
  /** True from `start()` until the script is over (never over with `loop`) or `stop()`. */
  readonly running: boolean
  /** The scripted participants that are on the hub now (in the order given). */
  participants(): Presence[]
}

interface Actor { spec: SimParticipant; presence?: Presence; transport?: Transport; timers: Set<unknown>; done: boolean }

export function createSimulation(o: SimulationOptions): Simulation {
  const setTimer = o.setTimer ?? ((fn, ms) => setTimeout(fn, ms))
  const clearTimer = o.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>))
  const actors: Actor[] = o.participants.map((spec) => ({ spec, timers: new Set(), done: false }))
  let running = false

  const join = (a: Actor) => {
    if (a.presence) return
    const s = a.spec
    const transport = o.hub.join({ name: s.name, ...(s.id !== undefined ? { id: s.id } : {}), ...(s.account !== undefined ? { account: s.account } : {}) })
    a.presence = createPresence({
      transport, name: s.name, session: o.session, color: s.color, role: s.role, owner: s.owner, audience: s.audience, now: o.now, setTimer, clearTimer,
    })
    a.transport = transport
  }
  const leave = (a: Actor) => {
    a.presence?.destroy(); a.transport?.close()
    a.presence = undefined; a.transport = undefined
  }
  const after = (a: Actor, ms: number, fn: () => void) => {
    const h = setTimer(() => { a.timers.delete(h); if (running) fn() }, Math.max(0, ms))
    a.timers.add(h)
  }
  const play = (a: Actor, action: SimAction) => {
    const p = a.presence
    if (!p) return
    if ('cursor' in action) p.cursor(action.cursor)
    else if ('view' in action) p.view(action.view)
    else if ('op' in action) p.op(action.op[0], action.op[1])
    // A setting goes out as the wire message itself instead of through a commands instance per scripted participant:
    // the screen on the other side applies it with its own `os` like any other, and a scripted `observer` can
    // still show how a refusal looks (a `createPresence` with `os` would not send it at all). It goes to the audience, like
    // everything else of the channel, never as a broadcast; with nobody in the audience there is nobody to send it to.
    else if ('setting' in action) { const to = p.audience(); if (to.length > 0) a.transport?.send({ channel: CHANNEL_PRESENCE, type: 'setting', to, body: { name: action.setting[0], value: action.setting[1] } }) }
    else if ('follow' in action) {
      const t = action.follow
      const id = t === null ? null : (p.get(t) ? t : p.participants().find((x) => x.name === t && !x.self)?.id ?? t)   // an id, or a name
      p.follow(id)
    } else if ('leave' in action) leave(a)
  }
  const lap = (a: Actor) => {
    join(a)
    const steps = [...a.spec.steps].sort((x, y) => x.at - y.at)
    for (const step of steps) after(a, step.at, () => { const { at: _at, ...action } = step; play(a, action as SimAction) })
    const end = steps.length ? Math.max(1, steps[steps.length - 1].at) : 0
    if (a.spec.loop && steps.length) after(a, end, () => lap(a))     // a participant that left joins again
    else after(a, end, () => { a.done = true; if (actors.every((x) => x.done)) running = false })
  }

  return {
    start() {
      if (running) return
      running = true
      for (const a of actors) { a.done = false; lap(a) }
    },
    stop() {
      running = false
      for (const a of actors) { for (const h of a.timers) clearTimer(h); a.timers.clear(); leave(a) }
    },
    get running() { return running },
    participants: () => actors.flatMap((a) => (a.presence ? [a.presence] : [])),
  }
}
