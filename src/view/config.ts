// Tunables of the view layer (`view` key of gesture-os.config.json). Same rules as the core resolveConfig: defaults < app
// json < user settings, never throws, invalid values are ignored (the previous layer wins).

export type DragAction = 'rotate' | 'pan'
export type PadScroll = 'zoom' | 'pan'
export type TwoFingers = 'pin' | 'zoom-pan' | 'off'

export interface ViewConfig {
  drag: DragAction        // 'rotate': what a left drag (or one finger) does; right or middle drag, Shift + drag and a swapped press do the other
  rotateTurns: number     // 1: a drag across the element's height turns the view this many full turns
  minPolarDeg: number     // 1: the view never looks more straight down than this (degrees from the vertical)
  maxPolarDeg: number     // 179: nor more straight up
  inertiaMs: number       // 140: after a drag is released, the view coasts and slows with this time constant (ms); 0 = it stops at once
  wheelMs: number         // 90: a mouse wheel notch eases over about this long (ms); a trackpad's small deltas follow at once
  wheelStep: number       // 25: the deltaY of one ×0.95 zoom step
  pinchGain: number       // 8: a trackpad pinch (wheel with ctrlKey) zooms this many times a wheel's deltaY
  padScroll: PadScroll    // 'zoom': a two-finger trackpad scroll (wheel without ctrlKey) zooms; 'pan': it moves the view
  elevateRate: number     // 0.0015: Shift + wheel moves the view up or down by deltaY × distance × this
  twoFingers: TwoFingers  // 'pin': two fingers hold the scene (move, turn, pinch at once); 'zoom-pan': their centre pans, their spread zooms (no turn); 'off': the app handles two fingers
  pinKMin: number         // 0.3: two fingers, the smallest scale applied at one move
  pinKMax: number         // 3: and the largest
  grazingDeg: number      // 13: below this view angle over the horizon, two fingers hold a plane facing the camera
  idleMs: number          // 250: a wheel event after this long starts a new wheel gesture (a new anchor under the pointer)
}

export const DEFAULT_VIEW: ViewConfig = Object.freeze({
  drag: 'rotate',
  rotateTurns: 1,
  minPolarDeg: 1,
  maxPolarDeg: 179,
  inertiaMs: 140,
  wheelMs: 90,
  wheelStep: 25,
  pinchGain: 8,
  padScroll: 'zoom',
  elevateRate: 0.0015,
  twoFingers: 'pin',
  pinKMin: 0.3,
  pinKMax: 3,
  grazingDeg: 13,
  idleMs: 250,
})

const CHOICES: Record<string, readonly string[]> = { drag: ['rotate', 'pan'], padScroll: ['zoom', 'pan'], twoFingers: ['pin', 'zoom-pan', 'off'] }
const KEYS = Object.keys(DEFAULT_VIEW) as (keyof ViewConfig)[]

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}
const valid = (k: string, v: unknown): boolean =>
  CHOICES[k] ? typeof v === 'string' && CHOICES[k].includes(v) : typeof v === 'number' && Number.isFinite(v) && v >= 0
const own = (src: Record<string, unknown>, k: string) => (Object.prototype.hasOwnProperty.call(src, k) ? src[k] : undefined)

/** Defaults < app json < user settings, reading `layer.view`. Never throws; always a complete, fresh object. */
export function resolveViewConfig(...layers: unknown[]): ViewConfig {
  const out: ViewConfig = { ...DEFAULT_VIEW }
  for (const layer of layers) {
    if (!isRecord(layer)) continue
    const view = own(layer, 'view')
    if (!isRecord(view)) continue
    for (const k of KEYS) {
      const v = own(view, k)
      if (valid(k, v)) (out as unknown as Record<string, unknown>)[k] = v
    }
  }
  return out
}

/** Human-readable warnings about `layer.view` (unknown keys, bad values); [] when clean. */
export function checkViewConfig(layer: unknown): string[] {
  const out: string[] = []
  if (layer === null || layer === undefined) return out
  if (!isRecord(layer)) return ['config must be an object']
  if (!('view' in layer)) return out
  const view = layer.view
  if (!isRecord(view)) return ['"view" must be an object']
  for (const key of Object.keys(view)) {
    if (!(KEYS as string[]).includes(key)) out.push(`unknown key "view.${key}"`)
    else if (!valid(key, view[key])) {
      const want = CHOICES[key] ? `one of ${CHOICES[key].join(', ')}` : 'a finite number >= 0'
      out.push(`"view.${key}" must be ${want} (got ${JSON.stringify(view[key])}); default used`)
    }
  }
  return out
}
