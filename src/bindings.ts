// Bindings: which triggers call which command or value. Pure (no DOM, no clock): parsing and normalising of
// triggers, layered binding lists, validation and the `when` mini-language.

export interface ParsedTrigger {
  origin: string       // 'mouse', 'touch', 'touch2', 'key', 'hand', 'wire'...
  gesture: string      // mouse/touch: 'drag', 'rightClick'. key: the key name. other origins: the opaque rest
  mods: string[]       // canonical modifier names in canonical order (mouse, touch, touchN and key only)
  key?: string         // key triggers: the canonical key name
}

export interface BindingSpec {
  trigger: string                // canonical after resolve
  when?: string | string[]
  priority?: number              // default: the command's / value's priority, else 0
  map?: string                   // values, continuous triggers: which measure drives it (default 'y')
  gain?: number                  // values: value units per measure unit (default 1)
  step?: number                  // values, discrete triggers: add this (negative allowed)
  smooth?: number                // values, continuous: smoothing time constant in ms (default 0 = none)
  repeat?: boolean               // key triggers: fire on auto-repeat (default false for commands, true for value steps)
}
export type BindingEntry = string | (Omit<BindingSpec, 'trigger'> & { trigger: string })
export type BindingsLayer = Record<string, BindingEntry[] | null>
export type Bindings = Record<string, BindingSpec[]>

export const DEFAULT_BINDINGS: Bindings = Object.freeze({}) as Bindings

/** Origins the core knows; any other origin is a layout object (or a future source) and is opaque. */
export const RESERVED_ORIGINS: readonly string[] = [
  'mouse', 'touch', 'touch2', 'touch3', 'touch4', 'touch5', 'key', 'hand', 'offhand', 'hands',
]

const MODIFIERS = ['Mod', 'Ctrl', 'Meta', 'Alt', 'Shift'] as const
const MOD_ALIASES: Record<string, string> = { mod: 'Mod', ctrl: 'Ctrl', control: 'Ctrl', meta: 'Meta', alt: 'Alt', shift: 'Shift' }

const KEY_NAMES: Record<string, string> = {
  esc: 'Escape', escape: 'Escape', ' ': 'Space', space: 'Space', spacebar: 'Space',
  del: 'Delete', delete: 'Delete', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight',
  arrowup: 'ArrowUp', arrowdown: 'ArrowDown', arrowleft: 'ArrowLeft', arrowright: 'ArrowRight',
  enter: 'Enter', return: 'Enter', tab: 'Tab', backspace: 'Backspace', home: 'Home', end: 'End',
  pageup: 'PageUp', pagedown: 'PageDown', insert: 'Insert',
}

/** Mouse and touch gestures (left button) and the button prefixes that apply to them. */
const BASE_GESTURES = ['tap', 'doubleTap', 'hold', 'drag', 'holdDrag']
const MOUSE_GESTURES: readonly string[] = [
  ...BASE_GESTURES,
  ...['right', 'middle'].flatMap((b) => [`${b}Click`, `${b}DoubleTap`, `${b}Hold`, `${b}Drag`, `${b}HoldDrag`]),
]
const TOUCH_GESTURES: readonly string[] = BASE_GESTURES

const isTouchN = (origin: string): boolean => /^touch[2-5]$/.test(origin)
const hasMods = (origin: string): boolean => origin === 'mouse' || origin === 'touch' || isTouchN(origin) || origin === 'key'

/** Canonical key name: one letter upper case, known names spelled in full, other names with their first letter up. */
export function normalizeKey(key: string): string {
  if (key === ' ') return 'Space'
  const k = key.trim()
  if (k === '') return ''
  const known = KEY_NAMES[k.toLowerCase()]
  if (known) return known
  if ([...k].length === 1) return k.toUpperCase()
  return k[0].toUpperCase() + k.slice(1)
}

type Detailed = ParsedTrigger | 'nokey' | null

function parseDetailed(text: string): Detailed {
  if (typeof text !== 'string') return null
  const i = text.indexOf(':')
  if (i < 0) return null
  let origin = text.slice(0, i).trim()
  if (RESERVED_ORIGINS.includes(origin.toLowerCase())) origin = origin.toLowerCase()
  const rest = text.slice(i + 1)
  if (origin === '') return null
  if (!hasMods(origin)) {
    const opaque = rest.trim()
    return opaque === '' ? null : { origin, gesture: opaque, mods: [] }
  }
  if (origin === 'key') {
    // The key itself may be '+' ('key:+', 'key:Shift++') or a space.
    let key: string
    let modText = ''
    let sep = true
    if (rest === '+') { key = '+'; sep = false }
    else if (rest.endsWith('++')) { key = '+'; modText = rest.slice(0, -2) }
    else {
      const j = rest.lastIndexOf('+')
      sep = j >= 0
      modText = sep ? rest.slice(0, j) : ''
      key = sep ? rest.slice(j + 1) : rest
    }
    const mods = parseMods(modText, sep)
    if (mods === null) return null
    const name = normalizeKey(key)
    if (name === '') return 'nokey'
    return { origin, gesture: name, mods, key: name }
  }
  // mouse / touch / touchN: modifiers, then the gesture name (case-sensitive)
  const parts = rest.trim().split('+')
  const gesture = parts[parts.length - 1].trim()
  if (gesture === '') return null
  const mods = parseMods(parts.slice(0, -1).join('+'), parts.length > 1)
  if (mods === null) return null
  return { origin, gesture, mods }
}

/** The text before the last '+' (a modifier list); `sep` = a '+' separated it from the key or gesture. */
function parseMods(text: string, sep: boolean): string[] | null {
  if (!sep) return []
  const out = new Set<string>()
  for (const raw of text.split('+')) {
    const m = MOD_ALIASES[raw.trim().toLowerCase()]
    if (!m) return null
    out.add(m)
  }
  return MODIFIERS.filter((m) => out.has(m))
}

/** `parseTrigger(text)` works on any spelling and returns the canonical parts, or null when malformed. */
export function parseTrigger(text: string): ParsedTrigger | null {
  const p = parseDetailed(text)
  return p === 'nokey' ? null : p
}

/** Canonical text of a trigger, or null when malformed. */
export function normalizeTrigger(text: string): string | null {
  if (typeof text !== 'string') return null
  const p = parseTrigger(text)
  if (!p) return null
  if (p.origin === 'key') return `key:${[...p.mods, p.key as string].join('+')}`
  if (!hasMods(p.origin)) return `${p.origin}:${p.gesture}`
  return `${p.origin}:${[...p.mods, p.gesture].join('+')}`
}

// ---- when ----

/** `name` truthy, `!name` falsy, `name:value` equal to String(state[name]), `!name:value` not equal. A list: all must hold. */
export function evalWhen(when: string | string[] | undefined, state: Record<string, unknown>): boolean {
  if (when === undefined) return true
  const items = Array.isArray(when) ? when : [when]
  for (const raw of items) {
    if (typeof raw !== 'string') return false
    let item = raw.trim()
    if (item === '') continue
    let negate = false
    if (item.startsWith('!')) { negate = true; item = item.slice(1).trim() }
    const i = item.indexOf(':')
    const ok = i < 0 ? !!state[item] : String(state[item.slice(0, i).trim()]) === item.slice(i + 1).trim()
    if (ok === negate) return false
  }
  return true
}

// ---- resolve ----

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const own = (o: Record<string, unknown>, k: string) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined)
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const validWhen = (v: unknown): v is string | string[] =>
  typeof v === 'string' || (Array.isArray(v) && v.every((x) => typeof x === 'string'))

const FIELDS = ['trigger', 'when', 'priority', 'map', 'gain', 'step', 'smooth', 'repeat']

/** One entry as a spec, or null when it cannot be read. Shared with `createCommands`; not exported by the package. */
export function readBinding(entry: unknown): BindingSpec | null {
  const src: Record<string, unknown> = typeof entry === 'string' ? { trigger: entry } : isRecord(entry) ? entry : {}
  const t = typeof src.trigger === 'string' ? normalizeTrigger(src.trigger) : null
  if (t === null) return null
  const spec: BindingSpec = { trigger: t }
  // A condition that cannot be read drops the entry: kept without it, the binding would apply everywhere.
  if (src.when !== undefined) {
    if (!validWhen(src.when)) return null
    spec.when = Array.isArray(src.when) ? [...src.when] : src.when
  }
  if (finite(src.priority)) spec.priority = src.priority
  if (typeof src.map === 'string' && src.map !== '') spec.map = src.map
  if (finite(src.gain)) spec.gain = src.gain
  if (finite(src.step) && src.step !== 0) spec.step = src.step
  if (finite(src.smooth) && src.smooth >= 0) spec.smooth = src.smooth
  if (typeof src.repeat === 'boolean') spec.repeat = src.repeat
  return spec
}

// An app may resolve at each read: a bad entry is told once, not at each dispatch.
const reported = new Set<string>()
function reportEntry(name: string, entry: unknown, i: number): void {
  const why = checkBindings({ [name]: [entry] }).join('; ').replaceAll(`bindings.${name}[0]`, `bindings.${name}[${i}]`)
  if (reported.has(why) || reported.size >= 200) return
  reported.add(why)
  console.warn(`gesture-os: ${why}; ignored`)
}

/** Defaults < app json < user settings. A later layer replaces the whole list of a name; `null` or `[]` unbinds it.
 *  An entry that cannot be read is skipped and warned about once; a list with none that can be read leaves the lower
 *  layer in place. Never throws; returns fresh objects. */
export function resolveBindings(...layers: (BindingsLayer | null | undefined)[]): Bindings {
  const out: Bindings = {}
  for (const layer of [DEFAULT_BINDINGS, ...layers]) {
    if (!isRecord(layer)) continue
    for (const name of Object.keys(layer)) {
      const list = layer[name]
      if (list === null) { delete out[name]; continue }
      if (!Array.isArray(list)) continue   // not a list: ignored, the lower layer stays
      if (list.length === 0) { delete out[name]; continue }
      const specs: BindingSpec[] = []
      list.forEach((entry: unknown, i) => {
        let spec: BindingSpec | null = null
        try { spec = readBinding(entry); if (!spec) reportEntry(name, entry, i) } catch (err) { console.error(err) }
        if (spec) specs.push(spec)
      })
      if (specs.length > 0) out[name] = specs   // an existing name keeps its place in the object
    }
  }
  return out
}

// ---- check ----

/** Human-readable warnings for a `bindings` layer; [] when clean. Messages start with `bindings.`. */
export function checkBindings(layer: unknown): string[] {
  const out: string[] = []
  if (layer === undefined) return out
  if (!isRecord(layer)) return ['bindings must be an object (name -> list of triggers)']
  const seen = new Map<string, { where: string; when: boolean }[]>()
  for (const name of Object.keys(layer)) {
    const list = layer[name]
    if (list === null) continue
    if (!Array.isArray(list)) {
      out.push(`bindings.${name} must be a list of triggers (or null to unbind)`)
      continue
    }
    list.forEach((entry, i) => {
      const at = `bindings.${name}[${i}]`
      if (typeof entry !== 'string' && !isRecord(entry)) { out.push(`${at} must be a trigger string or an object`); return }
      const obj: Record<string, unknown> = typeof entry === 'string' ? { trigger: entry } : entry
      if (isRecord(entry)) {
        for (const k of Object.keys(entry)) if (!FIELDS.includes(k)) out.push(`${at} has an unknown field "${k}"`)
        if (own(obj, 'when') !== undefined && !validWhen(obj.when)) out.push(`${at}.when must be a string or a list of strings`)
        if (own(obj, 'priority') !== undefined && !finite(obj.priority)) out.push(`${at}.priority must be a finite number`)
        if (own(obj, 'map') !== undefined && typeof obj.map !== 'string') out.push(`${at}.map must be a string`)
        if (own(obj, 'gain') !== undefined && !finite(obj.gain)) out.push(`${at}.gain must be a finite number`)
        if (own(obj, 'smooth') !== undefined && !(finite(obj.smooth) && obj.smooth >= 0)) out.push(`${at}.smooth must be a finite number >= 0`)
        if (own(obj, 'step') !== undefined && !(finite(obj.step) && obj.step !== 0)) out.push(`${at}.step must be a finite number other than 0`)
        if (own(obj, 'repeat') !== undefined && typeof obj.repeat !== 'boolean') out.push(`${at}.repeat must be true or false`)
      }
      if (typeof obj.trigger !== 'string') { out.push(`${at} has no trigger string`); return }
      const p = parseDetailed(obj.trigger)
      if (p === 'nokey') { out.push(`${at}: key trigger "${obj.trigger}" has no key`); return }
      if (p === null) { out.push(`${at}: malformed trigger "${obj.trigger}" (expected "<origin>:<gesture>")`); return }
      if (p.origin === 'mouse' && !MOUSE_GESTURES.includes(p.gesture)) {
        out.push(`${at}: unknown gesture "${p.gesture}" for "mouse" (${MOUSE_GESTURES.join(', ')})`)
      } else if (p.origin === 'touch' && !TOUCH_GESTURES.includes(p.gesture)) {
        out.push(`${at}: unknown gesture "${p.gesture}" for "touch" (${TOUCH_GESTURES.join(', ')}; touch has no right or middle button)`)
      } else if (isTouchN(p.origin) && p.gesture !== 'tap' && p.gesture !== 'drag') {
        out.push(`${at}: unknown gesture "${p.gesture}" for "${p.origin}" (tap, drag)`)
      }
      const canon = normalizeTrigger(obj.trigger) as string
      const list2 = seen.get(canon) ?? []
      list2.push({ where: at, when: own(obj, 'when') !== undefined })
      seen.set(canon, list2)
    })
  }
  for (const [canon, uses] of seen) {
    for (let a = 0; a < uses.length; a++) {
      for (let b = a + 1; b < uses.length; b++) {
        if (!uses[a].when && !uses[b].when) {
          out.push(`${uses[a].where} and ${uses[b].where}: trigger "${canon}" is bound twice with no \`when\``)
        }
      }
    }
  }
  return out
}
