import { checkBindings } from './bindings.ts'
import { checkGridConfig } from './grid/config.ts'
import { checkHandsConfig } from './hands/config.ts'
import { checkPagesConfig } from './pages/config.ts'
import { checkPanelsConfig } from './panels/config.ts'
import { checkViewConfig } from './view/config.ts'
import type { PressConfig, GestureOSConfig, GestureKitConfig, MarqueeConfig, Crossing } from './types.ts'

export type { PressConfig, GestureOSConfig, GestureKitConfig, MarqueeConfig, Crossing } from './types.ts'

export { DEFAULT_BINDINGS } from './bindings.ts'

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] }

export const DEFAULT_PRESS: PressConfig = Object.freeze({
  tapPx: 5,
  touchFactor: 2.4,
  clickMs: 450,
  holdMs: 300,
  doubleMs: 320,
  doublePx: 40,
  multiTapMs: 450,
  multiTapPx: 14,
})

export const DEFAULT_MARQUEE: MarqueeConfig = Object.freeze({ crossing: 'leftward-or-shift', minPx: 1 })

export const DEFAULT_CONFIG: GestureOSConfig = Object.freeze({ press: DEFAULT_PRESS, marquee: DEFAULT_MARQUEE })

// holdPx, holdTouchPx and holdDragPx default to null; they are left out of DEFAULT_PRESS (absent = null)
const NULLABLE_PRESS = ['holdPx', 'holdTouchPx', 'holdDragPx']
const PRESS_KEYS = [...Object.keys(DEFAULT_PRESS), ...NULLABLE_PRESS] as (keyof PressConfig)[]
const MARQUEE_KEYS = Object.keys(DEFAULT_MARQUEE) as (keyof MarqueeConfig)[]
const CROSSINGS: readonly string[] = ['leftward-or-shift', 'leftward', 'shift', 'never', 'always']
// `panels`, `grid`, `pages`, `hands` and `view` belong to their layers (src/panels/, src/grid/, src/pages/, src/hands/, src/view/):
// resolveConfig ignores them (the Vite virtual module passes them through untouched) and checkConfig hands each one to its
// layer's own checker. `bindings` is the same: checked by checkBindings (src/bindings.ts), resolved by resolveBindings.
const SECTION_CHECKS: Record<string, (layer: unknown) => string[]> = {
  panels: checkPanelsConfig, grid: checkGridConfig, pages: checkPagesConfig, hands: checkHandsConfig, view: checkViewConfig,
}
const TOP_KEYS = ['press', 'marquee', 'bindings', ...Object.keys(SECTION_CHECKS)]

function validCrossing(v: unknown): v is Crossing {
  return typeof v === 'string' && CROSSINGS.includes(v)
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function validNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0
}

const validPress = (k: string, v: unknown): v is number | null =>
  validNumber(v) || (v === null && NULLABLE_PRESS.includes(k))

/** Defaults < app json < user settings. Never throws; always returns a complete, fresh object. A top-level `panels` or `bindings` key is ignored here. */
export function resolveConfig(...layers: (DeepPartial<GestureOSConfig> | null | undefined)[]): GestureOSConfig {
  const press: PressConfig = { ...DEFAULT_PRESS }
  const marquee: MarqueeConfig = { ...DEFAULT_MARQUEE }
  const own = (src: Record<string, unknown>, k: string) => (Object.prototype.hasOwnProperty.call(src, k) ? src[k] : undefined)
  for (const layer of layers) {
    if (!isRecord(layer)) continue
    if (isRecord(layer.press)) {
      for (const k of PRESS_KEYS) {
        const v = own(layer.press, k)
        if (validPress(k, v)) (press as unknown as Record<string, number | null>)[k] = v
      }
    }
    if (isRecord(layer.marquee)) {
      const crossing = own(layer.marquee, 'crossing')
      if (validCrossing(crossing)) marquee.crossing = crossing
      const minPx = own(layer.marquee, 'minPx')
      if (validNumber(minPx)) marquee.minPx = minPx
    }
  }
  return { press, marquee }
}

/** Human-readable warnings (unknown keys, bad values) about every section of the file; [] when clean. */
export function checkConfig(layer: unknown): string[] {
  const out: string[] = []
  if (layer === null || layer === undefined) return out
  if (!isRecord(layer)) return ['config must be an object']
  for (const key of Object.keys(layer)) {
    if (!TOP_KEYS.includes(key)) out.push(`unknown key "${key}"`)
  }
  if ('bindings' in layer && layer.bindings !== undefined) out.push(...checkBindings(layer.bindings))
  for (const [key, check] of Object.entries(SECTION_CHECKS)) {
    if (layer[key] !== undefined) out.push(...check(layer))
  }
  if ('press' in layer) {
    const press = layer.press
    if (!isRecord(press)) {
      out.push('"press" must be an object')
    } else {
      for (const key of Object.keys(press)) {
        if (!(PRESS_KEYS as string[]).includes(key)) {
          out.push(`unknown key "press.${key}"`)
        } else if (!validPress(key, press[key])) {
          const nul = NULLABLE_PRESS.includes(key) ? ' or null' : ''
          out.push(`"press.${key}" must be a finite number >= 0${nul} (got ${JSON.stringify(press[key])}); default used`)
        }
      }
    }
  }
  if ('marquee' in layer) {
    const m = layer.marquee
    if (!isRecord(m)) {
      out.push('"marquee" must be an object')
    } else {
      for (const key of Object.keys(m)) {
        if (!(MARQUEE_KEYS as string[]).includes(key)) {
          out.push(`unknown key "marquee.${key}"`)
        } else if (key === 'crossing' && !validCrossing(m[key])) {
          out.push(`"marquee.crossing" must be one of ${CROSSINGS.join(', ')} (got ${JSON.stringify(m[key])}); default used`)
        } else if (key === 'minPx' && !validNumber(m[key])) {
          out.push(`"marquee.minPx" must be a finite number >= 0 (got ${JSON.stringify(m[key])}); default used`)
        }
      }
    }
  }
  return out
}
