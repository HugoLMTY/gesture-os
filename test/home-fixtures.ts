import type { GridLimits } from '../src/grid/geometry.ts'
import type { HomeRules, HomeTile } from '../src/home/index.ts'

/** A 4 x 6 portrait grid; `wide` may be 4 x 1 at most 4 x 2 and `tall` 1 x 1 to 1 x 4. */
export const limits: GridLimits = {
  columns: 4,
  rows: 6,
  sizeOf: (id) => (id.startsWith('wide') ? { min: { w: 2, h: 1 }, max: { w: 4, h: 2 } } : id.startsWith('tall') ? { min: { w: 1, h: 1 }, max: { w: 1, h: 4 } } : undefined),
}
export const rules = (o: Partial<HomeRules> = {}): HomeRules => ({ limits, ...o })
export const tile = (id: string, col: number, row: number, width = 1, height = 1, extra: Partial<HomeTile> = {}): HomeTile =>
  ({ id, col, row, width, height, type: 'widget', ref: id, ...extra })
export const ids = (tiles: readonly { id: string }[] | undefined): string[] => (tiles ?? []).map((t) => t.id)
