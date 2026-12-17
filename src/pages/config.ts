// Tunables of the pages layer. Same rules as the core resolveConfig: defaults < app json < user settings,
// never throws, invalid values are ignored (the previous layer wins).

export interface PagesConfig {
  loop: boolean              // true: next() after the last page goes back to the first (and prev() the other way). A drag never loops.
  idleMs: number | null      // null or 0: never. Else: after this long without touch(), go to idlePage
  idlePage: string | null    // null: the first page shown
  idleInApp: boolean         // false: with `apps` given to the pages, the idle return waits while an application is in front. true: it goes back anyway.
  dragPx: number             // 12: movement along the axis before a press becomes a page drag (px)
  dragShare: number          // 0.12: share of a page the drag must pass to change page (0..1)
  flickSpeed: number         // 0.5: pages per second; a faster release changes page whatever the distance
  edgeResistance: number     // 0.3: past the first or last page the track follows the pointer by this share (0..1)
}

export const DEFAULT_PAGES: PagesConfig = Object.freeze({
  loop: true,
  idleMs: null,
  idlePage: null,
  idleInApp: false,
  dragPx: 12,
  dragShare: 0.12,
  flickSpeed: 0.5,
  edgeResistance: 0.3,
})

const KEYS = Object.keys(DEFAULT_PAGES) as (keyof PagesConfig)[]
const UNIT = ['dragShare', 'edgeResistance']   // numbers in 0..1

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}
const own = (src: Record<string, unknown>, k: string) => (Object.prototype.hasOwnProperty.call(src, k) ? src[k] : undefined)
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

function validValue(k: string, v: unknown): boolean {
  switch (k) {
    case 'loop': case 'idleInApp': return typeof v === 'boolean'
    case 'idleMs': return v === null || (finite(v) && v >= 0)
    case 'idlePage': return v === null || (typeof v === 'string' && v !== '')
    default: return finite(v) && v >= 0 && (!UNIT.includes(k) || v <= 1)
  }
}
function expected(k: string): string {
  switch (k) {
    case 'loop': case 'idleInApp': return 'a boolean'
    case 'idleMs': return 'a finite number >= 0 or null'
    case 'idlePage': return 'a non-empty string or null'
    default: return UNIT.includes(k) ? 'a finite number between 0 and 1' : 'a finite number >= 0'
  }
}

/** Defaults < app json < user settings, reading `layer.pages`. Never throws; always a complete, fresh object. */
export function resolvePagesConfig(...layers: unknown[]): PagesConfig {
  const out: Record<string, unknown> = { ...DEFAULT_PAGES }
  for (const layer of layers) {
    if (!isRecord(layer)) continue
    const pages = own(layer, 'pages')
    if (!isRecord(pages)) continue
    for (const k of KEYS) {
      const v = own(pages, k)
      if (validValue(k, v)) out[k] = v
    }
  }
  return out as unknown as PagesConfig
}

/** Human-readable warnings about `layer.pages` (unknown keys, bad values); [] when clean. Never throws. */
export function checkPagesConfig(layer: unknown): string[] {
  const out: string[] = []
  if (layer === null || layer === undefined) return out
  if (!isRecord(layer)) return ['config must be an object']
  if (!('pages' in layer)) return out
  const pages = layer.pages
  if (!isRecord(pages)) return ['"pages" must be an object']
  for (const key of Object.keys(pages)) {
    if (!(KEYS as string[]).includes(key)) out.push(`unknown key "pages.${key}"`)
    else if (!validValue(key, pages[key])) {
      out.push(`"pages.${key}" must be ${expected(key)} (got ${JSON.stringify(pages[key])}); default used`)
    }
  }
  return out
}
