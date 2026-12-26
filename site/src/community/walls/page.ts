// A page of widgets: what each screen shows, as data. `gesture-os/home` keeps it, `MHome` draws it and arranges it.
import type { AppDefinition } from 'gesture-os/apps'
import type { GridLimits } from 'gesture-os/grid'
import type { HomeDoc, HomeTile } from 'gesture-os/home'
import type { HomeTileChoice } from 'mastok/home'
import { clock } from '../apps/clock'
import { drift } from '../apps/drift'
import { timer } from '../apps/timer'
import type { Text } from '../../shell/i18n'

export type ScreenId = 'living' | 'kitchen'
export const SCREEN_NAMES: Record<ScreenId, Text> = { living: { en: 'Living room', fr: 'Salon' }, kitchen: { en: 'Kitchen', fr: 'Cuisine' } }

export const APPS = [clock, timer, drift] as AppDefinition[]
export const APP_NAMES: Record<string, Text> = {
  clock: { en: 'Clock', fr: 'Horloge' },
  timer: { en: 'Timer', fr: 'Minuteur' },
  drift: { en: 'Drift', fr: 'Dérive' },
}

// Portrait cells. A widget can be resized between its two sizes, an icon keeps one cell.
const SIZES = {
  'clock-widget': { min: { w: 2, h: 1 }, max: { w: 3, h: 2 } },
  'timer-widget': { min: { w: 2, h: 2 }, max: { w: 3, h: 3 } },
}
const ONE = { min: { w: 1, h: 1 }, max: { w: 1, h: 1 } }
export const LIMITS: GridLimits = { columns: 3, rows: 4, sizeOf: (id) => SIZES[id as keyof typeof SIZES] ?? ONE }

// A widget is a tile that runs the application (`Widget.vue`), an `app` tile is its icon.
const widget = (ref: string, col: number, row: number): HomeTile => ({ id: `${ref}-widget`, type: 'widget', ref, col, row, width: 3, height: 2 })
const icon = (ref: string, col: number, row: number): HomeTile => ({ id: `${ref}-app`, type: 'app', ref, col, row, width: 1, height: 1 })

const TILES: Record<ScreenId, HomeTile[]> = {
  living: [widget('clock', 0, 0), icon('timer', 0, 2), icon('drift', 0, 3)],
  kitchen: [widget('timer', 0, 0), icon('clock', 0, 2), icon('drift', 0, 3)],
}
export const firstDoc = (screen: ScreenId): HomeDoc => ({ v: 1, pages: [{ id: 'main', kind: 'grid', tiles: TILES[screen] }] })

/** What "Add" offers: only what is not on the page yet. */
export function choices(locale: 'en' | 'fr'): HomeTileChoice[] {
  const name = (ref: string) => APP_NAMES[ref]![locale]
  const widgets = ['clock', 'timer'].map((ref): HomeTileChoice => (
    { id: `${ref}-widget`, type: 'widget', ref, name: `${name(ref)} (widget)`, icon: ref, width: 3, height: 2 }))
  const icons = APPS.map((app): HomeTileChoice => (
    { id: `${app.id}-app`, type: 'app', ref: app.id, name: name(app.id), icon: app.icon }))
  return [...widgets, ...icons]
}
