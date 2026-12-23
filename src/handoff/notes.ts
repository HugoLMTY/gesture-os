// Notes: small blocks of text and freehand strokes that a screen holds, and sends to another one with the same gesture as a
// view. On top of a handoff (given as an option), as a light view (`parts: false`, `implicit: false`): a note received never
// touches the settings, menus or windows. Nothing is drawn here; no DOM, no timer, and no clock but `now`. Only types are
// imported from the core. What comes from the network or a store is read again and bounded.
import type { Handoff, HandoffMode, HandoffView, HydrateContext, Target, TransferResult, Via } from './core.ts'
import { refusal } from './refusal.ts'

/** The kind of the view: a screen that registers it receives notes. */
export const NOTE_KIND = 'note'

/** Limits of what is held, sent and accepted. */
export const NOTE_LIMITS = {
  /** The text of a note, in characters (code points). */
  text: 1000,
  /** Strokes of a note. */
  strokes: 200,
  /** Points of all the strokes of a note. */
  points: 4000,
  /** Notes held by a screen. */
  notes: 30,
  /** Notes received from one sender and still here; an update of one of them does not count. */
  perSender: 3,
  /** Names (of a screen, of an author), in characters. */
  name: 80,
  /** A page id, in characters. */
  page: 128,
} as const

/** A freehand stroke: x0, y0, x1, y1... in 0..1 of the note's box, rounded to 1/1000. At least two points. */
export type NoteStroke = number[]

export interface Note {
  /** Made here, or kept from the sender: a note sent back keeps its id. */
  id: string
  /** Plain text, never HTML; line breaks allowed. */
  text: string
  /** Drawn over the text. */
  strokes: NoteStroke[]
  /** Top-left corner as shares 0..1 of the host; the renderer keeps the note whole in view. */
  at: { x: number; y: number }
  /** Stuck where it is: the renderer does not move it, and sending it sends a copy. */
  pinned: boolean
  /** The app's own page id it is pinned on (null: not pinned, or the app has no pages). */
  page: string | null
  /** Display name of the screen that made it first (null: made here). */
  author: string | null
  /** The peer that sent it here last (null: made here); `id` is only good while that peer is online. */
  from: { id: string; name: string } | null
  /** This screen's clock at the last change. */
  t: number
}

export interface NotesStore {
  /** What `save` got, or anything else (read leniently). */
  load(): unknown
  save(data: unknown): void
}

export interface NotesOptions {
  /** The handoff the notes travel with: the app's own, not a second one on the same transport. */
  handoff: Pick<Handoff, 'register' | 'send' | 'targets' | 'on'>
  /** This screen's name: the author of the notes made here, as the others see it. Default: they see the sending peer's name. */
  name?: string
  /** Read once at creation, written after each change. */
  store?: NotesStore
  /** Asked for each note received, as it would be held here; false refuses it (the sender keeps it). Default: accept all. */
  canReceive?: (note: Note, ctx: HydrateContext) => boolean
  /**
   * A small picture of the note named by `aim` (a `data:image/...` of at most 64 KB), shown on the target while the note is
   * dragged to it through the spatial controller. Default: no picture.
   */
  preview?: (note: Note) => string | null | Promise<string | null>
  now?: () => number
  newId?: () => string
}

export type NoteSendResult = TransferResult & {
  /** The target asked for. */
  to: string
  /** The note's id. */
  note: string
  /** A failure the other screen chose: why. Absent: unknown (another failure, or a screen that says it otherwise). */
  code?: NoteRefusal
}

export type NoteRefusal = 'invalid' | 'refused' | 'sender-limit' | 'limit'

/**
 * What a screen answers for each refusal. These words travel as the nack's `message` and are how the sender knows the
 * code, so they are part of the protocol: never reword them (screens of 0.9.0-rc.12 already send them).
 */
const REFUSALS: Record<NoteRefusal, string> = {
  invalid: 'not a note',
  refused: 'note refused',
  'sender-limit': 'too many notes from this screen',
  limit: 'too many notes here',
}
const refusalCodeOf = (message: string): NoteRefusal | undefined =>
  (Object.keys(REFUSALS) as NoteRefusal[]).find((r) => REFUSALS[r] === message)

export interface NotesEvents {
  /** The list changed. */
  change: readonly Note[]
  /** A note arrived. `updated`: it was already here, and its text and strokes were replaced. */
  received: { note: Note; from: { id: string; name: string }; via?: Via; updated: boolean }
  /** A screen confirmed a note (one event per screen), sent from here or dragged through the spatial controller. */
  sent: { note: Note; to: string; mode: HandoffMode }
  /** A note from another screen was not taken. */
  refused: { from: { id: string; name: string }; reason: NoteRefusal }
}

export interface Notes {
  /** The view registered with the handoff (done by `createNotes`): pass it as `view` to `handoff.send` or the spatial controller. */
  readonly view: object
  /** The same array until it changes. */
  list(): readonly Note[]
  get(id: string): Note | null
  /** A new note; with `page`, pinned on that page. Null at the limit of notes. */
  create(init?: { text?: string; at?: { x: number; y: number }; page?: string | null }): Note | null
  edit(id: string, patch: { text?: string }): boolean
  /** Adds one stroke: cleaned and rounded; false when it is not one, or past the limits. */
  stroke(id: string, points: number[]): boolean
  undoStroke(id: string): boolean
  clearStrokes(id: string): boolean
  /** False while pinned. */
  move(id: string, at: { x: number; y: number }): boolean
  pin(id: string, page?: string | null): boolean
  unpin(id: string): boolean
  /** Gone from the list and from the store. */
  close(id: string): boolean
  /** The screens that accept notes. */
  targets(): readonly Target[]
  /**
   * Sends the note to one screen or several, one after the other; one result per screen. It is moved (it leaves this screen
   * once the last screen answered, if at least one confirmed it) unless `mode: 'copy'` or it is pinned (always a copy). A
   * note changed or pinned while it was on its way stays. Sends asked for while one is running wait for their turn.
   */
  send(id: string, to: string | readonly string[], opts?: { mode?: HandoffMode }): Promise<NoteSendResult[]>
  /** Sends it back to `from`: that peer, else the only screen with the same name. `no-target` when there is none, or the note was made here. */
  reply(id: string, opts?: { mode?: HandoffMode }): Promise<NoteSendResult>
  /**
   * For a drag through the spatial controller: names the note the next transfer of `view` carries, and says its mode (give it
   * to `spatial.start`; 'copy' when pinned). `aim(null)` clears. Null when there is no such note.
   */
  aim(id: string | null): HandoffMode | null
  /** What `store.save` gets. */
  snapshot(): unknown
  /** Replaces the notes held with what a store holds now (lenient, bounded). Not saved back. */
  restore(data: unknown): void
  on<K extends keyof NotesEvents>(type: K, fn: (e: NotesEvents[K]) => void): () => void
  destroy(): void
}

/** What travels: a note without what belongs to the screen that holds it (place, pin, page, sender, clock). */
interface NoteContent { v: 1; id: string; text: string; strokes: NoteStroke[]; author: string | null }

const MAX_ID = 128
const REMEMBER = 32                 // ended transfers kept, for a send that found the view busy
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const share = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000
const isControl = (cp: number) => cp < 0x20 || (cp >= 0x7f && cp <= 0x9f) || cp === 0x2028 || cp === 0x2029
const isId = (v: unknown): v is string => typeof v === 'string' && v !== '' && v.length <= MAX_ID

/** `v` cut to `max` code points, control characters removed (line breaks and tabs kept when `lines`). */
function clean(v: string, max: number, lines: boolean): string {
  let out = '', n = 0
  for (const ch of v) {
    if (n >= max) break
    if (isControl(ch.codePointAt(0) ?? 0) && !(lines && (ch === '\n' || ch === '\t'))) continue
    out += ch
    n++
  }
  return out
}
const nameOf = (v: unknown): string | null => (typeof v === 'string' ? clean(v, NOTE_LIMITS.name, false) || null : null)
const pageOf = (v: unknown): string | null => (typeof v === 'string' && v !== '' && v.length <= NOTE_LIMITS.page ? v : null)
const atOf = (v: unknown): { x: number; y: number } | null =>
  isRecord(v) && finite(v.x) && finite(v.y) ? { x: share(v.x), y: share(v.y) } : null

/** A stroke of at most `room` points, or null. */
function strokeOf(v: unknown, room: number): NoteStroke | null {
  if (!Array.isArray(v) || v.length < 4 || v.length % 2 !== 0 || v.length > room * 2) return null
  const out: number[] = []
  for (const n of v) { if (!finite(n)) return null; out.push(share(n)) }
  return out
}
/** The strokes that fit the limits; `whole` is false when some were left out. */
function strokesOf(v: unknown): { strokes: NoteStroke[]; whole: boolean } {
  const strokes: NoteStroke[] = []
  if (!Array.isArray(v)) return { strokes, whole: false }
  let points = 0, whole = true
  for (const raw of v) {
    if (strokes.length >= NOTE_LIMITS.strokes) { whole = false; break }
    const s = strokeOf(raw, NOTE_LIMITS.points - points)
    if (!s) { whole = false; continue }
    points += s.length / 2
    strokes.push(s)
  }
  return { strokes, whole }
}
const pointsOf = (strokes: readonly NoteStroke[]) => strokes.reduce((n, s) => n + s.length / 2, 0)
const longer = (v: string, max: number) => v.length > max && [...v.slice(0, 2 * max + 2)].length > max

/**
 * What a sender gave, or null. Too long or too many is refused rather than cut: the sender of a move keeps its note only
 * when the answer is no.
 */
function readContent(v: unknown): NoteContent | null {
  if (!isRecord(v) || v.v !== 1 || !isId(v.id) || typeof v.text !== 'string' || longer(v.text, NOTE_LIMITS.text)) return null
  const { strokes, whole } = strokesOf(v.strokes)
  if (!whole) return null
  return { v: 1, id: v.id, text: clean(v.text, NOTE_LIMITS.text, true), strokes, author: nameOf(v.author) }
}

/** A note of a store, or null. What can be cut is cut. */
function readNote(v: unknown, now: number): Note | null {
  if (!isRecord(v) || !isId(v.id)) return null
  const pinned = v.pinned === true
  const from = isRecord(v.from) && isId(v.from.id) ? { id: v.from.id, name: nameOf(v.from.name) ?? '' } : null
  return {
    id: v.id,
    text: typeof v.text === 'string' ? clean(v.text, NOTE_LIMITS.text, true) : '',
    strokes: strokesOf(v.strokes).strokes,
    at: atOf(v.at) ?? { x: 0.4, y: 0.4 },
    pinned,
    page: pinned ? pageOf(v.page) : null,
    author: nameOf(v.author),
    from,
    t: finite(v.t) ? v.t : now,
  }
}

export function createNotes(o: NotesOptions): Notes {
  const handoff = o.handoff
  const now = o.now ?? (() => Date.now())
  const newId = o.newId ?? (() => `n-${now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`)
  const myName = nameOf(o.name)
  const listeners = new Map<keyof NotesEvents, Set<(e: never) => void>>()
  const unsubs: (() => void)[] = []
  let list: readonly Note[] = []
  let destroyed = false
  /** The note named by `aim`, and the one `send` is sending now (it wins). */
  let aimed: string | null = null
  let sending: string | null = null
  /** The note the last `serialize` gave: what `close` removes and `sent` reports. */
  let flight: Note | null = null
  let queue: Promise<unknown> = Promise.resolve()
  const ended = new Set<string>()                          // ids of the transfers of a note that are over
  const waiting = new Map<string, () => void>()

  const emit = <K extends keyof NotesEvents>(type: K, e: NotesEvents[K]) => {
    for (const fn of [...(listeners.get(type) ?? [])]) { try { (fn as (e: NotesEvents[K]) => void)(e) } catch (err) { console.error(err) } }
  }
  const get = (id: string): Note | null => list.find((n) => n.id === id) ?? null
  const copyOf = (n: Note): Note => ({ ...n, strokes: n.strokes.map((s) => [...s]), at: { ...n.at }, from: n.from ? { ...n.from } : null })
  const snapshot = () => ({ v: 1, notes: list.map(copyOf) })

  const save = () => {
    if (!o.store) return
    try {
      const r: unknown = o.store.save(snapshot())
      if (isRecord(r) && typeof r.then === 'function') void Promise.resolve(r).catch((err) => console.error(err))
    } catch (err) { console.error(err) }
  }
  const commit = (next: readonly Note[]) => { list = next; save(); emit('change', list) }
  /** Replaces one note with a changed copy. */
  const change = (id: string, patch: Partial<Note>): boolean => {
    if (destroyed || !get(id)) return false
    commit(list.map((n) => (n.id === id ? { ...n, ...patch, t: now() } : n)))
    return true
  }
  const remove = (id: string): boolean => {
    if (destroyed || !get(id)) return false
    if (aimed === id) aimed = null
    commit(list.filter((n) => n.id !== id))
    return true
  }
  /** It left for another screen: removed, unless it was pinned or changed on the way. */
  const leave = (gone: Note) => {
    const n = get(gone.id)
    if (n && !n.pinned && n.text === gone.text && JSON.stringify(n.strokes) === JSON.stringify(gone.strokes)) remove(n.id)
  }
  /** The middle, stepped aside while another note stands there. */
  const place = (): { x: number; y: number } => {
    for (let k = 0; ; k++) {
      const p = share(0.35 + (k % 10) * 0.03 + Math.floor(k / 10) * 0.01)
      const at = { x: p, y: p }
      if (k >= NOTE_LIMITS.notes || !list.some((n) => Math.abs(n.at.x - at.x) < 0.005 && Math.abs(n.at.y - at.y) < 0.005)) return at
    }
  }

  // ---- the view ----
  const view: HandoffView = {
    kind: NOTE_KIND,
    parts: false,
    implicit: false,
    refusalCode: refusalCodeOf,
    serialize() {
      const id = sending ?? aimed
      const n = id === null ? null : get(id)
      if (!n) throw new Error('no note is named')
      flight = n
      const content: NoteContent = { v: 1, id: n.id, text: n.text, strokes: n.strokes.map((s) => [...s]), author: n.author ?? myName }
      return content
    },
    hydrate(raw, ctx) {
      const from = { id: ctx.source.id, name: nameOf(ctx.source.name) ?? '' }
      const refuse = (reason: NoteRefusal): never => {
        emit('refused', { from, reason })
        throw refusal(REFUSALS[reason])
      }
      if (destroyed) throw refusal('notes are closed')
      const c = readContent(raw) ?? refuse('invalid')
      const old = get(c.id)
      const note: Note = old
        ? { ...old, text: c.text, strokes: c.strokes, from, t: now() }
        : { id: c.id, text: c.text, strokes: c.strokes, at: place(), pinned: false, page: null, author: c.author ?? (from.name || null), from, t: now() }
      if (o.canReceive) {
        let ok = false
        try { ok = o.canReceive(copyOf(note), ctx) === true } catch (err) { console.error(err) }
        if (!ok) refuse('refused')
      }
      if (!old) {
        if (list.filter((n) => n.from?.id === from.id).length >= NOTE_LIMITS.perSender) refuse('sender-limit')
        if (list.length >= NOTE_LIMITS.notes) refuse('limit')
      }
      commit(old ? list.map((n) => (n.id === note.id ? note : n)) : [...list, note])
      emit('received', ctx.via ? { note, from, via: ctx.via, updated: !!old } : { note, from, updated: !!old })
    },
    close() { if (flight) leave(flight) },
  }
  if (o.preview) {
    const draw = o.preview
    view.preview = () => { const n = aimed === null ? null : get(aimed); return n ? draw(copyOf(n)) : null }
  }

  unsubs.push(handoff.register(view, view))
  unsubs.push(handoff.on('sent', (e) => {
    if (e.kind === NOTE_KIND && flight) emit('sent', { note: flight, to: e.peer.id, mode: e.mode })
  }))
  unsubs.push(handoff.on('transfer', (e) => {
    if (e.role !== 'source' || e.kind !== NOTE_KIND || (e.phase !== 'done' && e.phase !== 'failed' && e.phase !== 'cancelled')) return
    ended.add(e.id)
    if (ended.size > REMEMBER) ended.delete(ended.values().next().value as string)
    waiting.get(e.id)?.()
  }))

  if (o.store) { try { load(o.store.load()) } catch (err) { console.error(err) } }
  function load(data: unknown) {
    const next: Note[] = []
    if (isRecord(data) && Array.isArray(data.notes)) {
      for (const raw of data.notes) {
        if (next.length >= NOTE_LIMITS.notes) break
        const n = readNote(raw, now())
        if (n && !next.some((m) => m.id === n.id)) next.push(n)
      }
    }
    list = next
  }

  // ---- sending ----
  const failed = (to: string, note: string, reason: 'no-target' | 'failed' | 'cancelled', message: string): NoteSendResult =>
    ({ ok: false, id: null, reason, message, to, note })

  /** One transfer. The view may be busy with one the app started itself (a drag): that one is waited for. */
  const transfer = async (id: string, to: string, mode: HandoffMode): Promise<NoteSendResult> => {
    for (;;) {
      if (destroyed) return failed(to, id, 'cancelled', 'destroyed')
      if (!get(id)) return failed(to, id, 'failed', 'no such note')
      sending = id
      let r: TransferResult
      try { r = await handoff.send(to, { view, mode }) }
      finally { sending = null }
      // a `code` can only come from this view (`refusalCode`), so it is a NoteRefusal
      if (r.ok || r.reason !== 'busy' || r.id === null) return { ...r, to, note: id } as NoteSendResult
      const other = r.id
      if (!ended.has(other)) await new Promise<void>((done) => waiting.set(other, done))
      waiting.delete(other)
    }
  }
  const sendNow = async (id: string, targets: string[], asked: HandoffMode | undefined): Promise<NoteSendResult[]> => {
    const n = get(id)
    const mode: HandoffMode = asked === 'copy' || n?.pinned ? 'copy' : 'move'
    // To several screens each one gets a copy, and the note leaves once all of them answered.
    const each: HandoffMode = targets.length > 1 ? 'copy' : mode
    const results: NoteSendResult[] = []
    for (const to of targets) {
      const r = await transfer(id, to, each)
      results.push(r.ok ? { ...r, mode } : r)
    }
    if (n && mode === 'move' && each === 'copy' && results.some((r) => r.ok)) leave(n)
    return results
  }

  const api: Notes = {
    view,
    list: () => list,
    get,
    create(init = {}) {
      if (destroyed || list.length >= NOTE_LIMITS.notes) return null
      let id = newId()
      for (let i = 0; i < 5 && (!isId(id) || get(id)); i++) id = newId()
      if (!isId(id) || get(id)) return null
      const page = pageOf(init.page)
      const note: Note = {
        id, text: typeof init.text === 'string' ? clean(init.text, NOTE_LIMITS.text, true) : '', strokes: [],
        at: atOf(init.at) ?? place(), pinned: page !== null, page, author: null, from: null, t: now(),
      }
      commit([...list, note])
      return note
    },
    edit(id, patch) {
      const n = get(id)
      if (destroyed || !n || !isRecord(patch)) return false
      if (patch.text === undefined) return true
      if (typeof patch.text !== 'string') return false
      const text = clean(patch.text, NOTE_LIMITS.text, true)
      return text === n.text ? true : change(id, { text })
    },
    stroke(id, points) {
      const n = get(id)
      if (!n || n.strokes.length >= NOTE_LIMITS.strokes) return false
      const s = strokeOf(points, NOTE_LIMITS.points - pointsOf(n.strokes))
      return s ? change(id, { strokes: [...n.strokes, s] }) : false
    },
    undoStroke(id) {
      const n = get(id)
      return n && n.strokes.length > 0 ? change(id, { strokes: n.strokes.slice(0, -1) }) : false
    },
    clearStrokes(id) {
      const n = get(id)
      return n && n.strokes.length > 0 ? change(id, { strokes: [] }) : false
    },
    move(id, at) {
      const n = get(id), p = atOf(at)
      if (destroyed || !n || !p || n.pinned) return false
      return p.x === n.at.x && p.y === n.at.y ? true : change(id, { at: p })
    },
    pin(id, page = null) {
      const n = get(id)
      const p = pageOf(page)
      if (destroyed || !n || (page !== null && p === null)) return false
      return n.pinned && n.page === p ? true : change(id, { pinned: true, page: p })
    },
    unpin(id) {
      const n = get(id)
      if (destroyed || !n) return false
      return n.pinned ? change(id, { pinned: false, page: null }) : true
    },
    close: remove,
    targets: () => handoff.targets(view),
    send(id, to, opts = {}) {
      const targets = [...new Set(typeof to === 'string' ? [to] : to)]
      const job = queue.then(() => sendNow(id, targets, opts.mode))
      queue = job.catch(() => {})
      return job
    },
    async reply(id, opts = {}) {
      const from = get(id)?.from
      if (!from) return failed('', id, 'no-target', get(id) ? 'the note was made here' : 'no such note')
      const targets = api.targets()
      let target = targets.find((t) => t.id === from.id)
      if (!target) {
        const named = targets.filter((t) => nameOf(t.name) === from.name)
        if (named.length === 1) target = named[0]                   // several screens of one name: not guessed
      }
      if (!target) return failed(from.id, id, 'no-target', 'that screen is gone')
      return (await api.send(id, target.id, opts))[0]
    },
    aim(id) {
      const n = id === null ? null : get(id)
      aimed = n ? n.id : null
      return n ? (n.pinned ? 'copy' : 'move') : null
    },
    snapshot,
    restore(data) {
      if (destroyed) return
      load(data)
      emit('change', list)
    },
    on(type, fn) {
      let set = listeners.get(type)
      if (!set) listeners.set(type, (set = new Set()))
      set.add(fn as (e: never) => void)
      return () => { set?.delete(fn as (e: never) => void) }
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      for (const u of unsubs.splice(0)) { try { u() } catch (err) { console.error(err) } }
      for (const done of [...waiting.values()]) done()
      waiting.clear(); ended.clear(); listeners.clear()
      list = []
      aimed = null
      flight = null
    },
  }
  return api
}
