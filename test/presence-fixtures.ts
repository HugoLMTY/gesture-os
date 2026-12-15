// Fakes shared by the presence tests: a manual clock with timers, and screens on a memory hub.
import { createPresence } from '../src/presence/core.ts'
import type { Presence, PresenceOptions } from '../src/presence/core.ts'
import { createMemoryHub } from '../src/transport/memory.ts'
import type { MemoryHub, MemoryHubOptions } from '../src/transport/memory.ts'
import type { Envelope, Transport } from '../src/transport/types.ts'

/** A clock and timers moved by hand. Timers fire in time order, then in creation order. */
export function fakeClock(start = 1000) {
  let t = start, n = 0
  const timers = new Map<number, { at: number; fn: () => void }>()
  const clock = {
    now: () => t,
    setTimer: (fn: () => void, ms: number) => { timers.set(++n, { at: t + ms, fn }); return n },
    clearTimer: (h: unknown) => { timers.delete(h as number) },
    /** Moves time by `ms`, firing what falls due on the way. */
    advance(ms: number) {
      const end = t + ms
      for (;;) {
        const due = [...timers.entries()].filter(([, x]) => x.at <= end).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0]
        if (!due) break
        timers.delete(due[0]); t = Math.max(t, due[1].at); due[1].fn()
      }
      t = end
    },
    get size() { return timers.size },
  }
  return clock
}
export type FakeClock = ReturnType<typeof fakeClock>

export interface Rig { hub: MemoryHub; clock: FakeClock; log: Envelope[]; flush(): void }
export function rig(hubOpts: MemoryHubOptions = {}): Rig {
  const clock = fakeClock()
  const log: Envelope[] = []
  const hub = createMemoryHub({ manual: true, now: clock.now, ...hubOpts, drop: (env, to) => { if (env.channel === 'presence') log.push(env); return hubOpts.drop?.(env, to) ?? false } })
  // Delivering can queue more (a reply): flush until quiet.
  const flush = () => { for (let i = 0; i < 20 && hub.pending > 0; i++) hub.flush() }
  return { hub, clock, log, flush }
}

export interface Screen { p: Presence; t: Transport; id: string; events: { type: string; e: unknown }[] }
export function screen(r: Rig, id: string, opts: Partial<PresenceOptions> & { account?: string } = {}): Screen {
  const { account, ...rest } = opts
  const transport = r.hub.join({ id, name: id, ...(account !== undefined ? { account } : {}) })
  const p = createPresence({ transport, now: r.clock.now, setTimer: r.clock.setTimer, clearTimer: r.clock.clearTimer, ...rest })
  const events: Screen['events'] = []
  for (const type of ['participants', 'cursor', 'view', 'follow', 'role', 'op', 'setting', 'refused'] as const) p.on(type, (e) => events.push({ type, e }))
  return { p, t: transport, id, events }
}
/** What a modified client would send: a presence message straight on the transport. */
export const raw = (s: Screen, type: string, body: unknown, to?: string) =>
  s.t.send(to === undefined ? { channel: 'presence', type, body } : { channel: 'presence', type, to, body })
export const of = (s: Screen, type: string) => s.events.filter((e) => e.type === type).map((e) => e.e)

import { createCommands } from '../src/commands.ts'
import type { Commands } from '../src/commands.ts'
/** A commands instance with one setting of each kind: `zoom` (value 0..10), `grid` (toggle), `mode` (choice a|b|c). */
export function settingsRig() {
  const os = createCommands({ now: () => 0 })
  const st = { zoom: 1, grid: false, mode: 'a' }
  os.value('zoom', { range: [0, 10], get: () => st.zoom, set: (v) => { st.zoom = v } })
  os.toggle('grid', { get: () => st.grid, set: (v) => { st.grid = v } })
  os.choice('mode', { options: ['a', 'b', 'c'], get: () => st.mode, set: (v) => { st.mode = v } })
  return { os: os as Commands, st }
}
