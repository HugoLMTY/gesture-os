// Commands, bindings dispatch and values. No DOM; clock and frame ticker are injectable.
// The app registers a function under a command name, the bindings say which triggers call it. A value is a
// continuous setting whose stream GestureOS owns: every writer goes through it, every reader watches it. A toggle
// (on/off) and a choice (one of a list) are the discrete settings: same events, same watchers, same snapshot.
import { checkBindings, evalWhen, normalizeKey, normalizeTrigger, parseTrigger, resolveBindings, RESERVED_ORIGINS } from './bindings.ts'
import type { Bindings, BindingsLayer, BindingSpec, ParsedTrigger } from './bindings.ts'
import type { Gestures } from './gestures.ts'
import type { GestureEvent, GestureType, Mods } from './types.ts'

export type CommandSource = 'mouse' | 'touch' | 'key' | 'hand' | 'layout' | 'mcp' | 'api' | 'app' | 'restore' | (string & {})

export interface CommandEvent {
  command: string                 // name of the command or value
  trigger: string                 // canonical trigger, or 'run' for os.run
  source: CommandSource
  phase?: 'start' | 'move' | 'end'
  cancelled?: boolean             // phase 'end' only
  at?: { x: number; y: number }
  mods: Mods
  args: Record<string, unknown>   // os.run args / TriggerInput.args, {} otherwise
  actor?: string                  // who acts (multiplayer later); passed through, never interpreted
  gesture?: GestureEvent          // when it comes from a Gestures instance
  native?: unknown
  data: Record<string, unknown>   // scratch shared by the phases of one continuous gesture
}
export type CommandHandler = (e: CommandEvent) => boolean | void        // `false` = not taken: try the next candidate
export interface ContinuousCommand {
  start?(e: CommandEvent): boolean | void   // false = not taken; otherwise this command owns the gesture
  move?(e: CommandEvent): void
  end?(e: CommandEvent): void
  run?(e: CommandEvent): boolean | void     // discrete triggers and os.run
}
export interface CommandOptions {
  label?: string
  priority?: number
  when?: string | string[] | ((e: CommandEvent) => boolean)
  /** A default behaviour that yields to any other registration of the name, silently (no "registered twice" warning),
   *  and comes back when that registration is removed. Used by `gesture-os/layout`. */
  fallback?: boolean
}

export interface ValueEvent { value: string; source: CommandSource; trigger: string; phase?: 'start' | 'move' | 'end'; actor?: string }
export interface ValueDef {
  range: [number, number]
  get(): number
  set(v: number, e: ValueEvent): void          // at most once per frame during a gesture
  commit?(from: number, to: number, e: ValueEvent): void   // once per finished change (one undo entry)
  snap?: number[]                               // applied at the end of a continuous gesture
  snapWithin?: number                           // default 5 % of the range span
  smooth?: number                               // default smoothing (ms) for continuous bindings without one
  label?: string
  priority?: number
  when?: string | string[]
}

export type SettingValue = number | boolean | string
export interface ToggleDef {
  get(): boolean
  set(v: boolean, e: ValueEvent): void
  commit?(from: boolean, to: boolean, e: ValueEvent): void   // once per change (one undo entry)
  label?: string
  priority?: number
  when?: string | string[]
}
export interface ChoiceDef {
  options: readonly string[] | (() => readonly string[])   // a function is read at each use (a live list)
  get(): string
  set(v: string, e: ValueEvent): void
  commit?(from: string, to: string, e: ValueEvent): void
  label?: string
  priority?: number
  when?: string | string[]
}
export interface CommandsSnapshot {
  values: Record<string, number>
  toggles: Record<string, boolean>
  choices: Record<string, string>
}

export interface TriggerInput {
  source?: CommandSource          // default from the origin
  phase?: 'start' | 'move' | 'end'   // absent = discrete
  cancelled?: boolean
  id?: string | number            // stream id: two hands can each run a continuous trigger (default '')
  at?: { x: number; y: number }
  mods?: Partial<Mods>
  measures?: Record<string, number>  // ABSOLUTE measures (x, y, distance, angle...); values use the change since start
  args?: Record<string, unknown>
  actor?: string
  native?: unknown
}

export interface CommandsOptions {
  gestures?: Gestures                     // the layer listens on it
  /** Resolved bindings or a layer as written in the settings. A function is read at each dispatch (live settings).
   *  An object edited in place is read again (a list changed, an entry added, removed or replaced); a field changed
   *  inside an entry object is not seen: replace the entry. An entry that cannot be read is skipped and warned
   *  about once. */
  bindings?: Bindings | BindingsLayer | (() => Bindings | BindingsLayer)
  state?: () => Record<string, unknown>   // for `when`; default () => ({})
  priority?: number                       // priority of the handlers registered on `gestures` (default 0)
  scale?: () => number                    // pointer measures: px per unit (default globalThis.innerHeight || 1000)
  mac?: boolean                           // Mod = Meta. default: same detection as dom.ts
  now?: () => number
  ticker?: (cb: (t: number) => void) => () => void   // like GesturesOptions.ticker
}

export interface ValueGrab { to(v: number): void; end(): void; cancel(): void; readonly value: number }

export interface Commands {
  command(name: string, handler: CommandHandler | ContinuousCommand, opts?: CommandOptions): () => void
  value(name: string, def: ValueDef): () => void
  toggle(name: string, def: ToggleDef): () => void
  choice(name: string, def: ChoiceDef): () => void
  run(name: string, args?: Record<string, unknown> & { source?: CommandSource; actor?: string; at?: { x: number; y: number } }): boolean
  trigger(trigger: string, input?: TriggerInput): boolean
  key(input: { key: string; code?: string; mods: Mods; repeat?: boolean; native?: unknown }): boolean
  grab(name: string, source: CommandSource, opts?: { actor?: string }): ValueGrab | null
  /** A setting of any kind (`T` is the type the app expects); `'*'` hears every change of every setting, after the setting's own watchers. */
  watch<T extends SettingValue = number>(name: string, fn: (v: T, e: ValueEvent) => void): () => void
  /** Called when a toggle, a choice or a value is registered or removed (not when it changes): a view that lists them reads again. */
  onSettings(fn: () => void): () => void
  notify(name: string, source?: CommandSource): void
  get<T extends SettingValue = number>(name: string): T | undefined
  holder(name: string): string | null
  describe(): { name: string; kind: 'command' | 'value' | 'toggle' | 'choice'; label?: string; triggers: string[]; options?: string[] }[]
  snapshot(): CommandsSnapshot
  /** Each part is optional; unknown names, wrong types, held values and choices outside their options are ignored. Calls `set` (and tells the watchers), never `commit`. */
  restore(s: { values?: Record<string, number>; toggles?: Record<string, boolean>; choices?: Record<string, string> }): void
  destroy(): void
}

// ---- internals ----

interface CmdReg { kind: 'command'; name: string; seq: number; handler: CommandHandler | ContinuousCommand; opts: CommandOptions }
interface ValReg { kind: 'value'; name: string; seq: number; def: ValueDef }
interface TogReg { kind: 'toggle'; name: string; seq: number; def: ToggleDef }
interface ChoReg { kind: 'choice'; name: string; seq: number; def: ChoiceDef }
type SettingReg = ValReg | TogReg | ChoReg
type Reg = CmdReg | SettingReg
interface Cand { reg: Reg; spec: BindingSpec | null; listed: number; prio: number; order: number }
interface TInfo { text: string; p: ParsedTrigger; mods: Mods; repeat: boolean }

/** State of one value change by a continuous stream or a grab. */
interface Change { v0: number; target: number; current: number; lastSet: number; pending: (() => void) | null; lastAt: number }
interface Stream {
  key: string; reg: CmdReg | ValReg; trigger: string; source: CommandSource; actor?: string
  data: Record<string, unknown>; args: Record<string, unknown>
  map: string; gain: number; smooth: number; m0: number; ch: Change | null
}

const NO_MODS: Mods = { shift: false, ctrl: false, alt: false, meta: false }
const MOD_KEYS: (keyof Mods)[] = ['ctrl', 'meta', 'alt', 'shift']
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isMacPlatform = (): boolean => {
  const nav = (globalThis as { navigator?: { platform?: string; userAgent?: string } }).navigator
  return /Mac/.test(`${nav?.platform ?? ''} ${nav?.userAgent ?? ''}`)
}
const sourceOf = (origin: string): CommandSource =>
  origin === 'mouse' ? 'mouse'
  : origin === 'touch' || /^touch[2-5]$/.test(origin) ? 'touch'
  : origin === 'key' ? 'key'
  : origin === 'hand' || origin === 'offhand' || origin === 'hands' ? 'hand'
  : 'layout'
/** A one-character key that is neither a letter nor a digit: Shift is ignored when matching it. */
const isSymbol = (k: string): boolean => [...k].length === 1 && k.toLowerCase() === k.toUpperCase() && !/\d/.test(k)

export function createCommands(opts: CommandsOptions = {}): Commands {
  const clock = opts.now ?? (() => performance.now())
  const mac = opts.mac ?? isMacPlatform()
  const scale = (): number => {
    try { const s = opts.scale ? opts.scale() : (globalThis as { innerHeight?: number }).innerHeight || 1000; return finite(s) && s !== 0 ? s : 1000 }
    catch (err) { console.error(err); return 1000 }
  }
  const tick = opts.ticker ?? ((cb: (t: number) => void): (() => void) => {
    const g = globalThis as { requestAnimationFrame?: (f: (t: number) => void) => number; cancelAnimationFrame?: (h: number) => void }
    if (typeof g.requestAnimationFrame === 'function') {
      const h = g.requestAnimationFrame(cb)
      return () => g.cancelAnimationFrame?.(h)
    }
    const h = setTimeout(() => cb(clock()), 16)
    return () => clearTimeout(h)
  })

  const regs = new Map<string, Reg>()
  const fallbacks = new Map<string, Reg>()   // `fallback: true` registrations, by name
  const streams = new Map<string, Stream>()
  const held = new Map<string, string>()          // value name -> holder
  const grabs = new Set<{ name: string; drop: () => void }>()
  const watchers = new Map<string, Set<(v: never, e: ValueEvent) => void>>()   // '*' = every setting
  const registryWatchers = new Set<() => void>()
  const told = new Map<string, SettingValue>()          // last value told to the watchers
  const parsed = new Map<string, ParsedTrigger | null>()
  const unsubs: (() => void)[] = []
  let seq = 0
  let destroyed = false

  const safe = <T>(fn: () => T, fallback: T): T => {
    try { return fn() } catch (err) { console.error(err); return fallback }
  }
  const parse = (text: string): ParsedTrigger | null => {
    if (!parsed.has(text)) parsed.set(text, parseTrigger(text))
    return parsed.get(text) ?? null
  }
  // ---- bindings: either form, read entry by entry with the parser of resolveBindings ----

  const reported = new Set<string>()
  const report = (key: string, message: string) => {
    if (reported.has(key)) return
    reported.add(key)
    console.warn(`gesture-os: ${message}; ignored`)
  }
  const entryKey = (name: string, entry: unknown): string =>
    `${name}\u0000${safe(() => JSON.stringify(entry) ?? String(entry), '?')}`
  /** One entry, or null when it cannot be read. A bad `when` counts: without it the binding would always fire. */
  const readEntry = (name: string, entry: unknown, i: number): BindingSpec | null => {
    const spec = resolveBindings({ entry: [entry as string] }).entry?.[0]
    const when = typeof entry === 'object' && entry !== null ? (entry as { when?: unknown }).when : undefined
    if (spec && (when === undefined || spec.when !== undefined)) return spec
    const why = checkBindings({ [name]: [entry] }).join('; ').replaceAll(`bindings.${name}[0]`, `bindings.${name}[${i}]`)
    report(entryKey(name, entry), why)
    return null
  }
  const resolve = (raw: unknown): Bindings => {
    const out: Bindings = {}
    if (raw === undefined || raw === null) return out
    if (typeof raw !== 'object' || Array.isArray(raw)) {
      report(entryKey('', raw), checkBindings(raw).join('; '))
      return out
    }
    for (const name of Object.keys(raw)) {
      safe(() => {
        const list = (raw as Record<string, unknown>)[name]
        if (list === undefined || list === null) return
        if (!Array.isArray(list)) { report(entryKey(name, list), checkBindings({ [name]: list }).join('; ')); return }
        const specs: BindingSpec[] = []
        list.forEach((entry, i) => {
          const spec = safe(() => readEntry(name, entry, i), null)
          if (spec) specs.push(spec)
        })
        if (specs.length > 0) out[name] = specs
      }, undefined)
    }
    return out
  }
  // What was last read and what it gave. The object is compared entry by entry (identity), so that an object
  // edited in place (a list pushed to, an entry replaced, a reactive settings object) is read again; only a field
  // changed inside an entry object is not seen.
  let readFrom: unknown
  let seen = new Map<string, unknown>()
  let resolved: Bindings = {}
  const lists = (raw: unknown): Map<string, unknown> => {
    const out = new Map<string, unknown>()
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
    for (const name of Object.keys(raw)) {
      const list = (raw as Record<string, unknown>)[name]
      out.set(name, Array.isArray(list) ? [...list] : list)
    }
    return out
  }
  const unchanged = (raw: unknown): boolean => {
    if (raw !== readFrom) return false
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return true
    const names = Object.keys(raw)
    if (names.length !== seen.size) return false
    for (const name of names) {
      if (!seen.has(name)) return false
      const was = seen.get(name)
      const list = (raw as Record<string, unknown>)[name]
      if (!Array.isArray(list) || !Array.isArray(was)) { if (was !== list) return false; continue }
      if (was.length !== list.length) return false
      for (let i = 0; i < list.length; i++) if (was[i] !== list[i]) return false
    }
    return true
  }
  const bindings = (): Bindings =>
    safe(() => {
      const raw = typeof opts.bindings === 'function' ? opts.bindings() : opts.bindings
      if (!unchanged(raw)) { resolved = resolve(raw); seen = lists(raw); readFrom = raw }
      return resolved
    }, {})
  const stateNow = (): Record<string, unknown> => safe(() => opts.state?.() ?? {}, {})

  const bounds = (def: ValueDef): [number, number] => {
    const [a, b] = def.range
    return a <= b ? [a, b] : [b, a]
  }
  const clampTo = (def: ValueDef, v: number): number => {
    const [lo, hi] = bounds(def)
    return Math.min(hi, Math.max(lo, v))
  }
  const snapped = (def: ValueDef, v: number): number => {
    if (!def.snap || def.snap.length === 0) return v
    const [lo, hi] = bounds(def)
    const within = def.snapWithin ?? 0.05 * (hi - lo)
    let best = v, bestD = Infinity
    for (const s of def.snap) {
      const d = Math.abs(s - v)
      if (d < bestD) { best = s; bestD = d }
    }
    return bestD <= within ? clampTo(def, best) : v
  }

  // ---- values: set, tell, commit ----

  const vev = (name: string, source: CommandSource, trigger: string, phase?: ValueEvent['phase'], actor?: string): ValueEvent => {
    const e: ValueEvent = { value: name, source, trigger }
    if (phase) e.phase = phase
    if (actor !== undefined) e.actor = actor
    return e
  }
  const tell = (name: string, v: SettingValue, e: ValueEvent) => {
    told.set(name, v)
    for (const key of [name, '*']) {
      for (const fn of [...(watchers.get(key) ?? [])]) safe(() => (fn as (v: SettingValue, e: ValueEvent) => void)(v, e), undefined)
    }
  }
  /** Calls def.set; the watchers are told only when it did not throw. */
  const write = (reg: SettingReg, v: SettingValue, e: ValueEvent): boolean => {
    try { (reg.def.set as (v: SettingValue, e: ValueEvent) => void)(v, e) } catch (err) { console.error(err); return false }
    tell(reg.name, v, e)
    return true
  }
  const commit = (reg: SettingReg, from: SettingValue, to: SettingValue, e: ValueEvent) => {
    if (from === to) return
    safe(() => (reg.def.commit as ((a: SettingValue, b: SettingValue, e: ValueEvent) => void) | undefined)?.(from, to, e), undefined)
  }
  /** The setting as its kind wants it (a number, a boolean, a string); undefined when get throws or answers another type. */
  const readSetting = (reg: SettingReg): SettingValue | undefined => {
    try {
      const v = reg.def.get()
      return reg.kind === 'value' ? (finite(v) ? v : undefined) : typeof v === (reg.kind === 'toggle' ? 'boolean' : 'string') ? v : undefined
    } catch (err) { console.error(err); return undefined }
  }
  const readValue = (reg: ValReg): number | undefined => readSetting(reg) as number | undefined
  const optionsOf = (reg: ChoReg): string[] => {
    try {
      const o = typeof reg.def.options === 'function' ? reg.def.options() : reg.def.options
      return Array.isArray(o) ? o.filter((x): x is string => typeof x === 'string') : []
    } catch (err) { console.error(err); return [] }
  }
  const registryChanged = () => { for (const fn of [...registryWatchers]) safe(fn, undefined) }

  // ---- frames of a continuous value stream ----

  const schedule = (ch: Change, frame: () => void) => {
    if (ch.pending) return
    ch.lastAt = clock()
    ch.pending = tick(frame)
  }
  const dropFrame = (ch: Change) => { if (ch.pending) { const c = ch.pending; ch.pending = null; safe(c, undefined) } }

  const startFrame = (s: Stream) => {
    const ch = s.ch as Change
    const reg = s.reg as ValReg
    const frame = (): void => {
      ch.pending = null
      if (streams.get(s.key) !== s) return
      const t = clock()
      const dt = Math.max(0, t - ch.lastAt)
      ch.lastAt = t
      const [lo, hi] = bounds(reg.def)
      if (s.smooth > 0) {
        ch.current += (ch.target - ch.current) * (1 - Math.exp(-dt / s.smooth))
        if (Math.abs(ch.target - ch.current) <= 1e-6 * (hi - lo)) ch.current = ch.target
      } else ch.current = ch.target
      if (ch.current !== ch.lastSet && write(reg, ch.current, vev(reg.name, s.source, s.trigger, 'move', s.actor))) ch.lastSet = ch.current
      if (ch.current !== ch.target) schedule(ch, frame)
    }
    schedule(ch, frame)
  }

  const release = (name: string, holder: string) => { if (held.get(name) === holder) held.delete(name) }

  // ---- candidates ----

  const modSet = (names: string[]): Mods => {
    const m = { ...NO_MODS }
    for (const n of names) {
      if (n === 'Mod') { if (mac) m.meta = true; else m.ctrl = true }
      else m[n.toLowerCase() as keyof Mods] = true
    }
    return m
  }
  const regPriority = (r: Reg): number => (r.kind === 'command' ? r.opts.priority : r.def.priority) ?? 0

  const matches = (bp: ParsedTrigger, T: TInfo): boolean => {
    if (bp.origin !== T.p.origin) return false
    if (bp.origin === 'key') {
      if (bp.key !== T.p.key) return false
      const want = modSet(bp.mods)
      const symbol = isSymbol(T.p.key as string)
      return MOD_KEYS.every((m) => (symbol && m === 'shift') || want[m] === T.mods[m])
    }
    if (bp.gesture !== T.p.gesture) return false
    if (bp.origin === 'mouse' || bp.origin === 'touch' || /^touch[2-5]$/.test(bp.origin)) {
      const want = modSet(bp.mods)
      return MOD_KEYS.every((m) => !want[m] || T.mods[m])
    }
    return true
  }

  const candidates = (T: TInfo): Cand[] => {
    const out: Cand[] = []
    const b = bindings()
    let order = 0
    for (const name of Object.keys(b)) {
      const reg = regs.get(name)
      for (const spec of b[name]) {
        const o = order++
        if (!reg) continue
        const bp = parse(spec.trigger)
        if (!bp || !matches(bp, T)) continue
        out.push({ reg, spec, listed: bp.mods.length, prio: spec.priority ?? regPriority(reg), order: o })
      }
    }
    if (out.length === 0 && T.p.gesture === 'tap' && !RESERVED_ORIGINS.includes(T.p.origin)) {
      const reg = regs.get(T.p.origin)
      if (reg && reg.kind === 'command') out.push({ reg, spec: null, listed: 0, prio: regPriority(reg), order: 0 })
    }
    return out.sort((a, b2) => b2.listed - a.listed || b2.prio - a.prio || a.order - b2.order || a.reg.seq - b2.reg.seq)
  }

  // ---- events ----

  const cmdEvent = (name: string, trigger: string, source: CommandSource, mods: Mods, input: TriggerInput,
    data: Record<string, unknown>, gesture?: GestureEvent): CommandEvent => {
    const e: CommandEvent = { command: name, trigger, source, mods: { ...mods }, args: input.args ?? {}, data }
    if (input.phase) e.phase = input.phase
    if (input.phase === 'end') e.cancelled = !!input.cancelled
    if (input.at) e.at = { ...input.at }
    if (input.actor !== undefined) e.actor = input.actor
    if (gesture) e.gesture = gesture
    if (input.native !== undefined) e.native = input.native
    return e
  }
  const whenOk = (c: Cand, e: CommandEvent, st: () => Record<string, unknown>): boolean => {
    if (c.spec?.when !== undefined && !evalWhen(c.spec.when, st())) return false
    const w = c.reg.kind === 'command' ? c.reg.opts.when : c.reg.def.when
    if (w === undefined) return true
    if (typeof w === 'function') return safe(() => w(e) !== false, false)
    return evalWhen(w, st())
  }

  // ---- dispatch ----

  const tinfo = (text: string, input: TriggerInput, repeat = false): TInfo | null => {
    const canon = normalizeTrigger(text)
    const p = canon === null ? null : parse(canon)
    if (!canon || !p) return null
    const mods: Mods = { ...NO_MODS }
    for (const k of MOD_KEYS) if (input.mods?.[k]) mods[k] = true
    if (p.origin === 'mouse' || p.origin === 'touch' || /^touch[2-5]$/.test(p.origin) || p.origin === 'key') {
      const listed = modSet(p.mods)
      for (const k of MOD_KEYS) if (listed[k]) mods[k] = true
    }
    return { text: canon, p, mods, repeat }
  }

  const streamKey = (T: TInfo, id: string | number | undefined) => `${T.text}\u0000${id ?? ''}`

  const dispatch = (text: string, input: TriggerInput, gesture?: GestureEvent, repeat = false): boolean => {
    if (destroyed) return false
    const T = tinfo(text, input, repeat)
    if (!T) return false
    const phase = input.phase
    if (phase === 'move' || phase === 'end') return continueStream(T, input, gesture)
    let st: Record<string, unknown> | null = null
    const getState = () => (st ??= stateNow())
    const source = input.source ?? sourceOf(T.p.origin)
    const data: Record<string, unknown> = {}
    for (const c of candidates(T)) {
      const trigger = c.spec?.trigger ?? T.text
      const e = cmdEvent(c.reg.name, trigger, source, T.mods, input, data, gesture)
      if (T.p.origin === 'key' && T.repeat) {
        // a held key never flips a toggle again unless the binding says `repeat`
        const wants = c.reg.kind === 'command' || c.reg.kind === 'toggle' ? c.spec?.repeat === true : (c.spec?.repeat ?? c.spec?.step !== undefined)
        if (!wants) continue
      }
      if (c.reg.kind === 'value' && held.has(c.reg.name)) continue
      if (!whenOk(c, e, getState)) continue
      if (phase === 'start') { if (startStream(c, T, input, e, gesture)) return true; continue }
      if (c.reg.kind === 'command') {
        const h = c.reg.handler
        const fn = typeof h === 'function' ? h : h.run ? h.run.bind(h) : null
        if (fn && safe(() => fn(e), false) !== false) return true
        continue
      }
      const ve = vev(c.reg.name, source, trigger, undefined, input.actor)
      const spec = c.spec
      if (c.reg.kind === 'toggle') { if (applyToggle(c.reg, {}, ve)) return true; continue }
      if (c.reg.kind === 'choice') { if (applyChoice(c.reg, spec?.step !== undefined ? { by: spec.step } : {}, ve)) return true; continue }
      if (applyValue(c.reg, spec?.step !== undefined ? { by: spec.step } : {}, ve)) return true
    }
    return false
  }

  /** Discrete change of a value: to / by / toggle. Returns false only when it cannot be read or written. */
  const applyValue = (reg: ValReg, ch: { to?: number; by?: number }, e: ValueEvent): boolean => {
    const from = readValue(reg)
    if (from === undefined) return false
    const [lo, hi] = bounds(reg.def)
    const to = clampTo(reg.def,
      ch.to !== undefined ? ch.to
      : ch.by !== undefined ? from + ch.by
      : from < (lo + hi) / 2 ? hi : lo)
    if (to === from) return true
    if (!write(reg, to, e)) return false
    commit(reg, from, to, e)
    return true
  }

  /** Discrete change of a toggle: to, else flip. Already there: no write, true. */
  const applyToggle = (reg: TogReg, ch: { to?: boolean }, e: ValueEvent): boolean => {
    const from = readSetting(reg)
    if (typeof from !== 'boolean') return false
    const to = ch.to ?? !from
    if (to === from) return true
    if (!write(reg, to, e)) return false
    commit(reg, from, to, e)
    return true
  }
  /** Discrete change of a choice: to (must be an option), else `by` steps (default 1), wrapping. */
  const applyChoice = (reg: ChoReg, ch: { to?: string; by?: number }, e: ValueEvent): boolean => {
    const from = readSetting(reg)
    if (typeof from !== 'string') return false
    const opts = optionsOf(reg)
    let to: string
    if (ch.to !== undefined) {
      if (!opts.includes(ch.to)) return false
      to = ch.to
    } else {
      const by = finite(ch.by) ? Math.trunc(ch.by) : 1
      if (opts.length === 0) return false
      // not in the list: forward starts before the first option, backward after the last
      const i = opts.indexOf(from)
      const at = i >= 0 ? i : by < 0 ? 0 : -1
      to = opts[(((at + by) % opts.length) + opts.length) % opts.length]
    }
    if (to === from) return true
    if (!write(reg, to, e)) return false
    commit(reg, from, to, e)
    return true
  }

  const startStream = (c: Cand, T: TInfo, input: TriggerInput, e: CommandEvent, gesture?: GestureEvent): boolean => {
    if (c.reg.kind === 'toggle' || c.reg.kind === 'choice') return false   // not continuous: the next candidate is tried
    const key = streamKey(T, input.id)
    const old = streams.get(key)
    if (old) endStream(old, { ...input, phase: 'end', cancelled: true }, gesture)
    const s: Stream = {
      key, reg: c.reg, trigger: e.trigger, source: e.source, actor: input.actor, data: e.data, args: e.args,
      map: c.spec?.map ?? 'y', gain: c.spec?.gain ?? 1, smooth: 0, m0: 0, ch: null,
    }
    if (c.reg.kind === 'command') {
      const h = c.reg.handler
      if (typeof h === 'function' || !h.start) return false
      const r = safe(() => h.start?.(e), false)
      if (r === false) return false
      streams.set(key, s)
      return true
    }
    const reg = c.reg
    const m0 = input.measures?.[s.map]
    if (!finite(m0)) return false
    const v0 = readValue(reg)
    if (v0 === undefined) return false
    s.m0 = m0
    s.smooth = c.spec?.smooth ?? reg.def.smooth ?? 0
    s.ch = { v0, target: v0, current: v0, lastSet: v0, pending: null, lastAt: clock() }
    streams.set(key, s)
    held.set(reg.name, s.trigger)
    return true
  }

  const continueStream = (T: TInfo, input: TriggerInput, gesture?: GestureEvent): boolean => {
    const s = streams.get(streamKey(T, input.id))
    if (!s) return false
    if (input.phase === 'end') { endStream(s, input, gesture); return true }
    if (s.reg.kind === 'command') {
      const h = s.reg.handler
      if (typeof h !== 'function' && h.move) {
        const move = h.move.bind(h)
        const e = cmdEvent(s.reg.name, s.trigger, s.source, T.mods, { ...input, args: input.args ?? s.args }, s.data, gesture)
        safe(() => move(e), undefined)
      }
      return true
    }
    const ch = s.ch as Change
    const m = input.measures?.[s.map]
    if (!finite(m)) return true
    ch.target = clampTo(s.reg.def, ch.v0 + s.gain * (m - s.m0))
    if (ch.target !== ch.current) startFrame(s)
    return true
  }

  const endStream = (s: Stream, input: TriggerInput, gesture?: GestureEvent) => {
    streams.delete(s.key)
    if (s.reg.kind === 'command') {
      const h = s.reg.handler
      if (typeof h !== 'function' && h.end) {
        const end = h.end.bind(h)
        const e = cmdEvent(s.reg.name, s.trigger, s.source, { ...NO_MODS, ...input.mods }, { ...input, phase: 'end', args: input.args ?? s.args }, s.data, gesture)
        safe(() => end(e), undefined)
      }
      return
    }
    const reg = s.reg
    const ch = s.ch as Change
    dropFrame(ch)
    const e = vev(reg.name, s.source, s.trigger, 'end', s.actor)
    if (input.cancelled) {
      if (ch.lastSet !== ch.v0) write(reg, ch.v0, e)
    } else {
      const final = snapped(reg.def, ch.target)
      if (final !== ch.lastSet) write(reg, final, e)
      commit(reg, ch.v0, final, e)
    }
    release(reg.name, s.trigger)
  }

  // ---- public: command / value ----

  const isFallback = (r: Reg): boolean => r.kind === 'command' && r.opts.fallback === true
  const register = (reg: Reg): (() => void) => {
    if (destroyed) return () => {}
    if (isFallback(reg)) {
      // Kept aside, so it comes back when the app's own registration of the name goes away.
      const prev = fallbacks.get(reg.name)
      fallbacks.set(reg.name, reg)
      const cur = regs.get(reg.name)
      if (!cur || cur === prev) { if (cur) drop(reg.name); regs.set(reg.name, reg) }
      return () => {
        if (fallbacks.get(reg.name) === reg) fallbacks.delete(reg.name)
        if (regs.get(reg.name) === reg) drop(reg.name)
      }
    }
    const old = regs.get(reg.name)
    if (old) {
      if (!isFallback(old)) console.warn(`gesture-os: "${reg.name}" is registered twice; the last registration replaces the previous one`)
      drop(reg.name)
    }
    regs.set(reg.name, reg)
    if (reg.kind !== 'command' && !told.has(reg.name)) {
      const v = readSetting(reg)
      if (v !== undefined) told.set(reg.name, v)
    }
    if (reg.kind !== 'command' || old?.kind === 'toggle' || old?.kind === 'choice' || old?.kind === 'value') registryChanged()
    return () => {
      if (regs.get(reg.name) !== reg) return
      drop(reg.name)
      const fallback = fallbacks.get(reg.name)
      if (fallback && !destroyed) regs.set(reg.name, fallback)
      if (reg.kind !== 'command') registryChanged()
    }
  }
  /** Unregister: its running streams and grabs end without writing anything. */
  const drop = (name: string) => {
    regs.delete(name)
    for (const [k, s] of [...streams]) {
      if (s.reg.name !== name) continue
      streams.delete(k)
      if (s.ch) dropFrame(s.ch)
      release(name, s.trigger)
    }
    held.delete(name)
    for (const g of [...grabs]) if (g.name === name) g.drop()
    told.delete(name)
  }

  const runOne = (name: string, args: Record<string, unknown>): boolean => {
    if (destroyed) return false
    const reg = regs.get(name)
    if (!reg) return false
    const { source, actor, at, ...rest } = args as { source?: CommandSource; actor?: string; at?: { x: number; y: number } } & Record<string, unknown>
    const src = source ?? 'api'
    const input: TriggerInput = { args: rest }
    if (actor !== undefined) input.actor = actor
    if (at) input.at = at
    const e = cmdEvent(name, 'run', src, NO_MODS, input, {})
    if (reg.kind === 'command') {
      const w = reg.opts.when
      if (w !== undefined && !(typeof w === 'function' ? safe(() => w(e) !== false, false) : evalWhen(w, stateNow()))) return false
      const h = reg.handler
      const fn = typeof h === 'function' ? h : h.run ? h.run.bind(h) : null
      if (!fn) return false
      return safe(() => fn(e), false) !== false
    }
    if (reg.def.when !== undefined && !evalWhen(reg.def.when, stateNow())) return false
    const ve = vev(name, src, 'run', undefined, actor)
    if (reg.kind === 'toggle') return applyToggle(reg, typeof rest.to === 'boolean' ? { to: rest.to } : {}, ve)
    if (reg.kind === 'choice') {
      return applyChoice(reg, typeof rest.to === 'string' ? { to: rest.to } : finite(rest.by) ? { by: rest.by } : {}, ve)
    }
    if (held.has(name)) return false
    return applyValue(reg, finite(rest.to) ? { to: rest.to } : finite(rest.by) ? { by: rest.by } : {}, ve)
  }

  // ---- public: key ----

  const keyInput = (input: { key: string; code?: string; mods: Mods; repeat?: boolean; native?: unknown }): boolean => {
    let k = input.key
    if (typeof input.code === 'string' && !/^[A-Za-z0-9]$/.test(k)) {
      const m = /^Digit(\d)$/.exec(input.code)
      if (m) k = m[1]
    }
    const name = normalizeKey(String(k))
    if (name === '') return false
    const ti: TriggerInput = { mods: input.mods }
    if (input.native !== undefined) ti.native = input.native
    return dispatch(`key:${name}`, ti, undefined, !!input.repeat)
  }

  // ---- public: grab ----

  const grab = (name: string, source: CommandSource, o: { actor?: string } = {}): ValueGrab | null => {
    if (destroyed) return null
    const reg = regs.get(name)
    if (!reg || reg.kind !== 'value' || held.has(name)) return null
    const v0 = readValue(reg)
    if (v0 === undefined) return null
    held.set(name, source)
    let last = v0
    let done = false
    const finish = () => { done = true; release(name, source); grabs.delete(handle) }
    const handle = {
      name,
      drop() { if (!done) finish() },
      cancel() { if (done) return; if (last !== v0) write(reg, v0, vev(name, source, source, 'end', o.actor)); finish() },
    }
    grabs.add(handle)
    return {
      to(v) {
        if (done || !finite(v)) return
        const c = clampTo(reg.def, v)
        if (c === last) return
        if (write(reg, c, vev(name, source, source, 'move', o.actor))) last = c
      },
      end() {
        if (done) return
        finish()
        commit(reg, v0, last, vev(name, source, source, 'end', o.actor))
      },
      cancel() { handle.cancel() },
      get value() { return last },
    }
  }

  // ---- gestures layer ----

  if (opts.gestures) {
    const g = opts.gestures
    const hopts = { priority: opts.priority ?? 0, id: 'commands', label: 'Commands and bindings' }
    const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
    const triggerOf = (e: GestureEvent, type: GestureType | 'tap'): string | null => {
      if (type === 'multiTap' || type === 'multiDrag') {
        return e.fingers >= 2 && e.fingers <= 5 ? `touch${e.fingers}:${type === 'multiTap' ? 'tap' : 'drag'}` : null
      }
      const origin = e.kind === 'mouse' ? 'mouse' : 'touch'
      const name = e.button === 'left' ? type : e.button + (type === 'tap' ? 'Click' : cap(type))
      return `${origin}:${name}`
    }
    const inputOf = (e: GestureEvent): TriggerInput => {
      const s = scale()
      const input: TriggerInput = {
        mods: e.mods, at: { x: e.x, y: e.y }, native: e.native, measures: { x: e.x / s, y: -e.y / s },
        id: e.pointerId,
      }
      if (e.actor !== undefined) input.actor = e.actor   // the instance's actor, passed through
      return input
    }
    for (const type of ['tap', 'doubleTap', 'hold', 'multiTap'] as const) {
      unsubs.push(g.on(type, (e) => {
        const t = triggerOf(e, type)
        if (!t) return false
        const input = inputOf(e)
        if (dispatch(t, input, e)) return true
        if (type === 'doubleTap') { const t2 = triggerOf(e, 'tap'); return !!t2 && dispatch(t2, input, e) }
        return false
      }, hopts))
    }
    for (const type of ['drag', 'holdDrag', 'multiDrag'] as const) {
      unsubs.push(g.on(type, (e) => {
        const t = triggerOf(e, type)
        if (!t || !e.phase) return false
        const input: TriggerInput = { ...inputOf(e), phase: e.phase }
        if (e.phase === 'end') input.cancelled = !!e.cancelled
        return dispatch(t, input, e)
      }, hopts))
    }
  }

  return {
    command(name, handler, o = {}) { return register({ kind: 'command', name, seq: seq++, handler, opts: o }) },
    value(name, def) { return register({ kind: 'value', name, seq: seq++, def }) },
    run: (name, args = {}) => runOne(name, args),
    trigger: (text, input = {}) => dispatch(text, input),
    key: keyInput,
    grab,
    toggle(name, def) { return register({ kind: 'toggle', name, seq: seq++, def }) },
    choice(name, def) { return register({ kind: 'choice', name, seq: seq++, def }) },
    watch<T extends SettingValue = number>(name: string, fn: (v: T, e: ValueEvent) => void) {
      let set = watchers.get(name)
      if (!set) watchers.set(name, (set = new Set()))
      const f = fn as (v: never, e: ValueEvent) => void
      set.add(f)
      return () => { set.delete(f) }
    },
    onSettings(fn) {
      registryWatchers.add(fn)
      return () => { registryWatchers.delete(fn) }
    },
    notify(name, source = 'app') {
      const reg = regs.get(name)
      if (destroyed || !reg || reg.kind === 'command') return
      const v = readSetting(reg)
      if (v === undefined || told.get(name) === v) return
      tell(name, v, vev(name, source, source))
    },
    get<T extends SettingValue = number>(name: string) {
      const reg = regs.get(name)
      return (reg && reg.kind !== 'command' ? readSetting(reg) : undefined) as T | undefined
    },
    holder: (name) => held.get(name) ?? null,
    describe() {
      const b = bindings()
      return [...regs.values()]
        .sort((x, y) => (x.name < y.name ? -1 : x.name > y.name ? 1 : 0))
        .map((r) => {
          const label = r.kind === 'command' ? r.opts.label : r.def.label
          const triggers = (Array.isArray(b[r.name]) ? b[r.name] : []).map((s) => s.trigger)
          const d: { name: string; kind: Reg['kind']; label?: string; triggers: string[]; options?: string[] } = { name: r.name, kind: r.kind, triggers }
          if (label !== undefined) d.label = label
          if (r.kind === 'choice') d.options = optionsOf(r)
          return d
        })
    },
    snapshot() {
      const out: CommandsSnapshot = { values: {}, toggles: {}, choices: {} }
      for (const r of regs.values()) {
        if (r.kind === 'command') continue
        const v = readSetting(r)
        if (v === undefined) continue
        if (r.kind === 'value') out.values[r.name] = v as number
        else if (r.kind === 'toggle') out.toggles[r.name] = v as boolean
        else out.choices[r.name] = v as string
      }
      return out
    },
    restore(s) {
      if (destroyed || !s || typeof s !== 'object') return
      const part = (p: unknown): Record<string, unknown> => (typeof p === 'object' && p !== null ? p as Record<string, unknown> : {})
      const values = part(s.values), toggles = part(s.toggles), choices = part(s.choices)
      const ve = (name: string) => vev(name, 'restore', 'restore')
      for (const name of Object.keys(values)) {
        const reg = regs.get(name)
        const v = values[name]
        if (!reg || reg.kind !== 'value' || held.has(name) || !finite(v)) continue
        write(reg, clampTo(reg.def, v), ve(name))
      }
      for (const name of Object.keys(toggles)) {
        const reg = regs.get(name)
        if (reg && reg.kind === 'toggle' && typeof toggles[name] === 'boolean') write(reg, toggles[name], ve(name))
      }
      for (const name of Object.keys(choices)) {
        const reg = regs.get(name)
        const v = choices[name]
        if (reg && reg.kind === 'choice' && typeof v === 'string' && optionsOf(reg).includes(v)) write(reg, v, ve(name))
      }
    },
    destroy() {
      if (destroyed) return
      for (const u of unsubs) u()
      unsubs.length = 0
      for (const s of streams.values()) if (s.ch) dropFrame(s.ch)
      streams.clear(); held.clear(); grabs.clear(); regs.clear(); fallbacks.clear(); watchers.clear(); registryWatchers.clear(); told.clear()
      destroyed = true
    },
  }
}
