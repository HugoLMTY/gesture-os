// Named arrangements: where the user's items are, saved under a name, chosen back, with what was on screen set aside.
// Pure (no DOM, no clock, no storage): the app keeps `toJSON()` and gives it back as `initial`.
import type { LayoutCore, LayoutSnapshot } from './core.ts'
import { idsOf, zoneItemsOf, zoneKindOf, WINDOW_KINDS } from './spec.ts'
import type { ArrangementPreset, ItemRef, LayoutSpec } from './spec.ts'

/** The user's moves, in every mode and width: what `layout.items()` gives. */
type Items = LayoutSnapshot['overrides']

export interface Arrangement {
  id: string
  name: string
  items: Items
  preset?: true                  // written with the layout (`arrangements`): cannot be changed or removed
}

export interface ArrangementsState {
  list: Arrangement[]            // the spec's presets first (`preset: true`), then the saved ones
  current: string | null         // the last one chosen or saved, even if the layout changed since
  draft: Items | null            // what was on screen, unsaved, when one was chosen
  active: { id: string; name: string; changed: boolean } | null   // the one on screen, and whether it changed since
}

export interface ArrangementsOptions {
  /** Saved state to start from (what `toJSON()` gave): read leniently, unknown items forgotten. */
  initial?: unknown
  /** The name proposed when none is given; default `Arrangement ${n}`. */
  nameOf?: (n: number) => string
}

export interface Arrangements {
  state(): ArrangementsState
  /** Called after any change of the state, never twice for the same one. Returns unsubscribe. */
  subscribe(fn: (state: ArrangementsState) => void): () => void
  /** Saves what is on screen under a new id (returned); a taken name gets a number. */
  save(name?: string): string
  /** Overwrites a saved arrangement with what is on screen. False for a preset or an unknown id. */
  update(id: string): boolean
  /** False for an empty name, a preset or an unknown id; a taken name gets a number. */
  rename(id: string, name: string): boolean
  /** What was removed and where it was among the saved ones, for `insert` (undo); null when nothing was. */
  remove(id: string): { arrangement: Arrangement; index: number } | null
  /** Puts an arrangement among the saved ones; its name, and its id when taken, are made free again. */
  insert(arrangement: Arrangement, index: number): boolean
  /** Applies an arrangement; `null` applies the draft. False, and nothing changes, when there is none. */
  choose(id: string | null): boolean
  /** `{ v: 1, list, current, draft }` with the saved ones only, for `initial`. */
  toJSON(): unknown
  destroy(): void
}

type ArrangementsLayout = Pick<LayoutCore, 'items' | 'setItems' | 'cleanItems' | 'label' | 'subscribe' | 'subscribeItems' | 'spec'>

const PRESET_PREFIX = 'preset:'
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** The canonical text of some moves: keys sorted, lists as they are. */
const canonical = (v: unknown): string =>
  JSON.stringify(v, (_k, x: unknown) => (isRecord(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x))
const same = (a: Items, b: Items) => canonical(a) === canonical(b)
const isEmpty = (items: Items) => Object.keys(items).length === 0
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/** A preset as moves of the default context (no mode, wide): the spec's lists with its own zones replaced. */
function presetItems(spec: LayoutSpec, preset: ArrangementPreset): Items {
  const lists: Record<string, ItemRef[]> = {}
  for (const z of Object.keys(spec.zones)) lists[z] = zoneItemsOf(spec, z, null, false) ?? []
  const placed = new Set(Object.values(preset.zones).flatMap((l) => idsOf(l)))
  for (const z of Object.keys(lists)) {
    if (Object.prototype.hasOwnProperty.call(preset.zones, z)) { lists[z] = preset.zones[z]; continue }
    const window = WINDOW_KINDS.includes(zoneKindOf(spec, z, false))
    // a window keeps its panel: the button and the window are two placements
    const gone = (id: string) => placed.has(id) && !(window && spec.items[id]?.type === 'panel')
    lists[z] = lists[z].flatMap((r): ItemRef[] => {
      if (!Array.isArray(r)) return gone(r) ? [] : [r]
      const rest = r.filter((id) => !gone(id))
      return rest.length > 0 ? [rest] : []
    })
  }
  return { '*': lists }
}

export function createArrangements(layout: ArrangementsLayout, opts: ArrangementsOptions = {}): Arrangements {
  const nameOf = opts.nameOf ?? ((n: number) => `Arrangement ${n}`)
  let saved: Arrangement[] = []
  let current: string | null = null
  let draft: Items | null = null
  let destroyed = false
  const subs = new Set<(state: ArrangementsState) => void>()

  const presets = (): Arrangement[] =>
    Object.entries(layout.spec.arrangements ?? {}).map(([key, p]) => ({
      id: PRESET_PREFIX + key,
      name: layout.label(p.label) || key,
      items: layout.cleanItems(presetItems(layout.spec, p)),
      preset: true as const,
    }))
  const all = (): Arrangement[] => [...presets(), ...saved]
  const own = (id: string) => saved.find((a) => a.id === id)

  /** "name", "name 2", "name 3"…: the first one no other arrangement has. */
  const free = (name: string, but?: string): string => {
    const taken = new Set(all().filter((a) => a.id !== but).map((a) => a.name))
    let out = name
    for (let n = 2; taken.has(out); n++) out = `${name} ${n}`
    return out
  }
  const nextId = () => String(saved.reduce((max, a) => Math.max(max, Number(a.id) || 0), 0) + 1)
  /** The draft is dropped when it is one of the list, or no move at all. */
  const tidy = () => {
    if (draft && (isEmpty(draft) || all().some((a) => same(a.items, draft as Items)))) draft = null
  }

  if (isRecord(opts.initial)) {
    const raw = opts.initial
    const seen = new Set<string>()
    for (const a of Array.isArray(raw.list) ? raw.list : []) {
      if (!isRecord(a) || typeof a.id !== 'string' || typeof a.name !== 'string') continue
      if (a.id === '' || a.id.startsWith(PRESET_PREFIX) || a.name.trim() === '' || seen.has(a.id)) continue
      seen.add(a.id)
      saved.push({ id: a.id, name: a.name, items: layout.cleanItems(a.items) })
    }
    if (typeof raw.current === 'string') current = raw.current
    if (raw.draft !== undefined && raw.draft !== null) draft = layout.cleanItems(raw.draft)
    tidy()
  }

  const state = (): ArrangementsState => {
    const list = all()
    const screen = layout.items()
    const found = list.find((a) => a.id === current) ?? list.find((a) => same(a.items, screen))
    return copy({
      list, current, draft,
      active: found ? { id: found.id, name: found.name, changed: !same(found.items, screen) } : null,
    })
  }

  let told = canonical(state())
  const emit = () => {
    if (destroyed) return
    const next = state()
    const key = canonical(next)
    if (key === told) return
    told = key
    for (const fn of [...subs]) {
      try { fn(next) } catch (err) { console.error(err) }
    }
  }
  const changed = () => { tidy(); emit() }

  // the layout's view carries its language (preset names), its items what is on screen
  const offView = layout.subscribe(emit)
  const offItems = layout.subscribeItems(emit)

  return {
    state,
    subscribe(fn) {
      subs.add(fn)
      return () => { subs.delete(fn) }
    },
    save(name) {
      if (destroyed) return ''
      const id = nextId()
      saved.push({ id, name: free(name?.trim() || nameOf(saved.length + 1)), items: layout.items() })
      current = id
      changed()
      return id
    },
    update(id) {
      const a = destroyed ? undefined : own(id)
      if (!a) return false
      a.items = layout.items()
      current = id
      changed()
      return true
    },
    rename(id, name) {
      const a = destroyed ? undefined : own(id)
      const wanted = name.trim()
      if (!a || wanted === '') return false
      a.name = free(wanted, id)
      changed()
      return true
    },
    remove(id) {
      const index = destroyed ? -1 : saved.findIndex((a) => a.id === id)
      if (index < 0) return null
      const [arrangement] = saved.splice(index, 1)
      if (current === id) current = null
      changed()
      return { arrangement: copy(arrangement), index }
    },
    insert(arrangement, index) {
      if (destroyed || !arrangement || arrangement.preset || !Number.isFinite(index)) return false
      const { id, name } = arrangement
      if (typeof id !== 'string' || id.startsWith(PRESET_PREFIX) || typeof name !== 'string' || name.trim() === '') return false
      const next = { id: id === '' || own(id) ? nextId() : id, name: free(name.trim()), items: layout.cleanItems(arrangement.items) }
      saved.splice(Math.min(Math.max(Math.trunc(index), 0), saved.length), 0, next)
      changed()
      return true
    },
    choose(id) {
      if (destroyed) return false
      const to = id === null ? draft : all().find((a) => a.id === id)?.items
      if (!to) return false
      const screen = layout.items()
      const unsaved = !isEmpty(screen) && !all().some((a) => same(a.items, screen)) && !same(screen, to)
      draft = unsaved ? screen : id === null ? null : draft
      current = id
      tidy()
      layout.setItems(to)
      emit()
      return true
    },
    toJSON: () => copy({ v: 1, list: saved, current, draft }),
    destroy() {
      destroyed = true
      offView()
      offItems()
      subs.clear()
    },
  }
}
