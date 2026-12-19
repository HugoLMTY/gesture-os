// Shares the grabs of a free page between the screens that show it, through a channel of a canvas of `gesture-os/presence`
// (`createPlaces`). Only the gesture travels: the page itself stays controlled, the host shares it (a server, a `createShared`).
// No DOM, no timer, no clock; nothing throws; what comes from the network is read again and bounded. This module imports the
// presence types only: `gesture-os/space` does not load `gesture-os/presence`. EXPERIMENTAL: see src/space/index.ts.
import type { PlaceCanvas } from '../presence/places.ts'
import type { Box } from '../panels/geometry.ts'
import type { Space, SpaceGrabState } from './core.ts'
import { finite, isElementId, isRecord, parseAnchor } from './model.ts'
import type { SpaceAnchor } from './model.ts'

export interface SpaceLiveOptions {
  /** My participant id (`presence.id`). */
  me: string
  /** The channel of the canvas that carries the holds. 1 to 64 characters, `[a-z0-9][a-z0-9:-]*`. Default `'space'`. */
  name?: string
}

/** `PLACE_LIMITS.key` of `gesture-os/presence` (a test checks they are the same): the longest key of a channel. */
const KEY_MAX = 64
const PREFIX = 'h:'
const NAME = /^[a-z0-9][a-z0-9:-]{0,63}$/
/** How many `end`s of elements are remembered at most, so a late state of the same hold is not taken for a new one. */
const MEMO_MAX = 256

interface Held { by: string; n: number; at: SpaceAnchor; size: Box | null }
interface Mine { pointer: string; id: string; n: number; announced: boolean; sent: boolean }

const keyOf = (id: string): string | null => (isElementId(id) && PREFIX.length + id.length <= KEY_MAX ? PREFIX + id : null)

/** One hold read from the channel's state: `null` when it is not a readable one. */
function readHeld(v: unknown): Held | null {
  if (!isRecord(v)) return null
  if (typeof v.by !== 'string' || v.by.length < 1 || v.by.length > 100) return null
  if (!finite(v.n) || !Number.isInteger(v.n) || v.n < 0 || v.n > 2 ** 31) return null
  const at = parseAnchor(v.at)
  if (!at) return null
  let size: Box | null = null
  if (v.w !== undefined || v.h !== undefined) {
    if (!finite(v.w) || !finite(v.h) || v.w <= 0 || v.h <= 0) return null
    size = { width: v.w, height: v.h }
  }
  return { by: v.by, n: v.n, at, size }
}

/**
 * Shares the grabs of a space with the screens that show the same canvas (a page of `createPlaces`): while I hold an element the
 * others see it move and cannot grab it; when I drop it they keep it where it was until their host gives them the page. Returns
 * what undoes it.
 *
 * The channel (`canvas.channel(name)`) carries, per element held, the key `h:<id>`: `{ by, n, at, w?, h? }` (`n` counts the grabs
 * of that participant), `null` once the grab is over; and the command `end { id, n, dropped }` sent at the end of a grab.
 *
 * - I send: at every `grab` event, for each local `move` or `resize` grab whose `anchor` is not `null`, my `h:<id>`; for each
 *   grab that ended and that I had announced, `end` then `null`. A role that cannot write, or a channel that is not active, sends
 *   nothing (and nothing else happens).
 * - I receive: at every `state` of the channel, and when the participants here change, each readable `h:<id>` of someone else
 *   who is here becomes `space.hold(id, { by, at, size })`; one that went (null, absent, unreadable, the participant left) ends
 *   the hold it had made. `end` ends it at once, `dropped` keeping its last rectangle until the host's next `setPage`, and the
 *   states of the same `(by, n)` that arrive late are ignored.
 * - Two screens that take the same element at the same time both keep their grab here (the other's hold is refused by the
 *   grab); the last drop the host applies wins. This module does not arbitrate.
 *
 * Nothing proves who writes a key: `by` is what the participant says, within what the channel's roles allow.
 */
export function connectSpaceLive(space: Space, canvas: Pick<PlaceCanvas, 'channel' | 'here' | 'on'>, o: SpaceLiveOptions): () => void {
  const noop = () => {}
  const me = isRecord(o) && typeof o.me === 'string' ? o.me : ''
  const name = isRecord(o) && o.name !== undefined ? o.name : 'space'
  if (me === '' || typeof name !== 'string' || !NAME.test(name) || !space || !canvas) return noop
  let channel: ReturnType<PlaceCanvas['channel']>
  try { channel = canvas.channel(name) } catch { return noop }
  if (!channel) return noop

  let dead = false
  let counter = 0
  const mine: Mine[] = []
  /** The holds I made from the channel: the one `(by, n)` I show for each element. */
  const shown = new Map<string, { by: string; n: number }>()
  /** The last `end` received per element: its states of the same `(by, n)` are late ones. */
  const ended = new Map<string, { by: string; n: number }>()

  const safe = <T>(fn: () => T, fallback: T): T => { try { return fn() } catch { return fallback } }

  // ---- what I send
  const announce = (g: SpaceGrabState): void => {
    if (g.kind === 'detach') return
    const key = keyOf(g.id)
    if (key === null) return
    let m = mine.find((x) => x.pointer === g.pointer && x.id === g.id)
    if (g.anchor === null) {
      // Back where it started (or nothing a drop would write): the others see the page's rectangle again; the grab goes on.
      if (m && m.announced && m.sent) { safe(() => channel.set({ [key]: null }), false); m.sent = false }
      return
    }
    if (!m) { m = { pointer: g.pointer, id: g.id, n: ++counter, announced: false, sent: false }; mine.push(m) }
    const value: Record<string, unknown> = { by: me, n: m.n, at: g.anchor }
    if (g.size) { value.w = g.size.width; value.h = g.size.height }
    if (safe(() => channel.set({ [key]: value }), false)) { m.announced = true; m.sent = true }
  }
  const finish = (e: { id: string; pointer: string; kind: string; dropped: boolean }): void => {
    const i = mine.findIndex((x) => x.pointer === e.pointer && x.id === e.id)
    if (i < 0) return
    const m = mine[i]!
    mine.splice(i, 1)
    const key = keyOf(m.id)
    if (!m.announced || key === null) return
    safe(() => channel.send('end', { id: m.id, n: m.n, dropped: e.dropped === true }), false)
    safe(() => channel.set({ [key]: null }), false)
  }
  const onGrab = (e: { grabs: readonly SpaceGrabState[]; ended: readonly { id: string; pointer: string; kind: string; dropped: boolean }[] }): void => {
    if (dead) return
    for (const x of e.ended ?? []) finish(x)
    for (const g of e.grabs) if (g.kind === 'move' || g.kind === 'resize') announce(g)
    // An element I held here is free again: a hold of someone else's on it can be shown now.
    if ((e.ended ?? []).length > 0) sync()
  }

  // ---- what I receive
  function sync(): void {
    if (dead) return
    const state = safe(() => channel.state() as Readonly<Record<string, unknown>>, {})
    const present = new Set(safe(() => canvas.here(), []).map((p) => p.id))
    const raw = new Map<string, Held>()
    for (const k of Object.keys(state)) {
      if (!k.startsWith(PREFIX) || k.length > KEY_MAX) continue
      const id = k.slice(PREFIX.length)
      if (!isElementId(id)) continue
      const h = readHeld(state[k])
      if (h) raw.set(id, h)
    }
    // An `end` is forgotten once the state no longer says that hold (its null arrives after it).
    for (const [id, m] of [...ended]) { const h = raw.get(id); if (!h || h.by !== m.by || h.n !== m.n) ended.delete(id) }
    const wanted = new Map<string, Held>()
    for (const [id, h] of raw) {
      if (h.by === me || !present.has(h.by)) continue
      const m = ended.get(id)
      if (m && m.by === h.by && m.n === h.n) continue
      wanted.set(id, h)
    }
    for (const [id, h] of wanted) {
      const ok = safe(() => space.hold(id, h.size ? { by: h.by, at: h.at, size: h.size } : { by: h.by, at: h.at }), false)
      if (ok) shown.set(id, { by: h.by, n: h.n })
      else if (shown.delete(id)) safe(() => space.hold(id, null), false)
    }
    for (const id of [...shown.keys()]) {
      if (wanted.has(id)) continue
      shown.delete(id)
      safe(() => space.hold(id, null), false)
    }
  }
  const onEnd = (e: { from: string; type: string; body: unknown }): void => {
    if (dead || e.type !== 'end' || !isRecord(e.body)) return
    const b = e.body
    if (typeof b.id !== 'string' || !isElementId(b.id) || !finite(b.n) || !Number.isInteger(b.n) || typeof e.from !== 'string' || e.from === me) return
    const s = shown.get(b.id)
    if (s && s.by === e.from && s.n === b.n) {
      shown.delete(b.id)
      safe(() => space.hold(b.id as string, null, { keep: b.dropped === true }), false)
    }
    ended.delete(b.id)
    ended.set(b.id, { by: e.from, n: b.n })
    if (ended.size > MEMO_MAX) { const first = ended.keys().next().value; if (first !== undefined) ended.delete(first) }
  }

  const offs: (() => void)[] = [
    space.on('grab', onGrab),
    safe(() => channel.on('state', () => sync()), noop),
    safe(() => channel.on('cmd', onEnd), noop),
    safe(() => canvas.on('here', () => sync()), noop),
  ]
  sync()

  return () => {
    if (dead) return
    dead = true
    for (const off of offs) safe(off, undefined)
    for (const m of mine) { const key = keyOf(m.id); if (m.announced && key !== null) safe(() => channel.set({ [key]: null }), false) }
    mine.length = 0
    for (const id of [...shown.keys()]) safe(() => space.hold(id, null), false)
    shown.clear()
    ended.clear()
  }
}
