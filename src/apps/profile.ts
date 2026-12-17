// Screen profiles: what a kind of screen (a wall, a tablet, a phone, a kiosk) allows. Pure data. Same rules as the other
// layers: `resolveProfile` never throws and returns a fresh object, `checkProfile` never throws and returns messages.

export interface ScreenProfile {
  id: string
  /** The screen has a home view the user can go back to (a hint for the host; `home()` itself always works). */
  home: boolean
  /** The screen has a switcher of the running applications (`setSwitcher(true)` is refused without it). */
  switcher: boolean
  /** The user may edit the layout on this screen. */
  edit: boolean
  /** Id of the base application of the screen (kiosk): opened at once, never closed, never suspended. `null`: none. */
  kiosk: string | null
  /** Most front applications kept mounted; beyond it the oldest paused one is suspended. */
  maxAlive: number
  grid: { columns: number; rows: number }
  /** `cells`: the unit of the screen in cells across its short side; `share`: the part of the short side it uses. */
  unit: { cells: number; share: number }
  /** Milliseconds without a touch before the screen goes back to its idle page; `null`: never. */
  idleMs: number | null
}

export type ProfileName = 'desktop' | 'wall' | 'tablet' | 'phone' | 'kiosk'

const freeze = (p: ScreenProfile): ScreenProfile => {
  Object.freeze(p.grid)
  Object.freeze(p.unit)
  return Object.freeze(p)
}

export const PROFILES: { readonly desktop: ScreenProfile; readonly wall: ScreenProfile; readonly tablet: ScreenProfile; readonly phone: ScreenProfile; readonly kiosk: ScreenProfile } = Object.freeze({
  desktop: freeze({ id: 'desktop', home: true, switcher: true, edit: true, kiosk: null, maxAlive: 4, grid: { columns: 8, rows: 6 }, unit: { cells: 64, share: 0.75 }, idleMs: null }),
  wall: freeze({ id: 'wall', home: true, switcher: true, edit: false, kiosk: null, maxAlive: 3, grid: { columns: 6, rows: 12 }, unit: { cells: 54, share: 0.85 }, idleMs: null }),
  tablet: freeze({ id: 'tablet', home: true, switcher: true, edit: true, kiosk: null, maxAlive: 3, grid: { columns: 6, rows: 8 }, unit: { cells: 48, share: 0.75 }, idleMs: null }),
  phone: freeze({ id: 'phone', home: true, switcher: true, edit: true, kiosk: null, maxAlive: 2, grid: { columns: 4, rows: 6 }, unit: { cells: 24, share: 0.5 }, idleMs: null }),
  kiosk: freeze({ id: 'kiosk', home: false, switcher: false, edit: false, kiosk: null, maxAlive: 2, grid: { columns: 6, rows: 8 }, unit: { cells: 48, share: 0.75 }, idleMs: null }),
})

/** What an application id looks like. */
export const APP_ID = /^[a-z0-9][a-z0-9-]{0,31}$/
export const isAppId = (v: unknown): v is string => typeof v === 'string' && APP_ID.test(v)

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const int = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
const KEYS = ['id', 'home', 'switcher', 'edit', 'kiosk', 'maxAlive', 'grid', 'unit', 'idleMs']

const copy = (p: ScreenProfile): ScreenProfile => ({ ...p, grid: { ...p.grid }, unit: { ...p.unit } })

/** Reads the valid fields of a layer into `out`; `problems` collects what was ignored. Never throws. */
function apply(out: ScreenProfile, layer: unknown, problems: string[]): void {
  if (layer === null || layer === undefined) return
  if (!isRecord(layer)) { problems.push('a profile must be an object'); return }
  for (const k of Object.keys(layer)) if (!KEYS.includes(k)) problems.push(`unknown key "${k}"`)
  const v = layer
  if ('id' in v) { if (typeof v.id === 'string' && v.id.length > 0 && v.id.length <= 64) out.id = v.id; else problems.push('id must be a non-empty string of at most 64 characters') }
  for (const k of ['home', 'switcher', 'edit'] as const) {
    if (k in v) { if (typeof v[k] === 'boolean') out[k] = v[k] as boolean; else problems.push(`${k} must be true or false`) }
  }
  if ('kiosk' in v) { if (v.kiosk === null || isAppId(v.kiosk)) out.kiosk = v.kiosk; else problems.push('kiosk must be null or an application id') }
  if ('maxAlive' in v) { if (int(v.maxAlive, 1, 16)) out.maxAlive = v.maxAlive; else problems.push('maxAlive must be a whole number from 1 to 16') }
  if ('grid' in v) {
    const g = v.grid
    if (!isRecord(g)) problems.push('grid must be { columns, rows }')
    else {
      if ('columns' in g) { if (int(g.columns, 1, 64)) out.grid.columns = g.columns; else problems.push('grid.columns must be a whole number from 1 to 64') }
      if ('rows' in g) { if (int(g.rows, 1, 64)) out.grid.rows = g.rows; else problems.push('grid.rows must be a whole number from 1 to 64') }
    }
  }
  if ('unit' in v) {
    const u = v.unit
    if (!isRecord(u)) problems.push('unit must be { cells, share }')
    else {
      if ('cells' in u) { if (typeof u.cells === 'number' && Number.isFinite(u.cells) && u.cells > 0 && u.cells <= 1000) out.unit.cells = u.cells; else problems.push('unit.cells must be a number above 0 and at most 1000') }
      if ('share' in u) { if (typeof u.share === 'number' && Number.isFinite(u.share) && u.share > 0 && u.share <= 1) out.unit.share = u.share; else problems.push('unit.share must be a number above 0 and at most 1') }
    }
  }
  if ('idleMs' in v) { if (v.idleMs === null || int(v.idleMs, 0, 86_400_000)) out.idleMs = v.idleMs; else problems.push('idleMs must be null or a whole number of milliseconds (at most one day)') }
}

/**
 * A complete, fresh profile: the base (a name of `PROFILES`, or a profile, whose missing fields come from `tablet`), then
 * each layer in turn. A layer is a partial profile; null, undefined and invalid fields are ignored. Never throws.
 */
export function resolveProfile(base: ScreenProfile | keyof typeof PROFILES, ...layers: unknown[]): ScreenProfile {
  const out = copy(PROFILES.tablet)
  const sink: string[] = []
  if (typeof base === 'string') { const p = (PROFILES as Record<string, ScreenProfile>)[base]; if (p) apply(out, p, sink) }
  else apply(out, base, sink)
  for (const l of layers) apply(out, l, sink)
  return out
}

/** Readable messages about a layer (`[]` when clean); never throws. */
export function checkProfile(layer: unknown): string[] {
  const problems: string[] = []
  try { apply(copy(PROFILES.tablet), layer, problems) } catch { problems.push('the profile could not be read') }
  return problems
}
