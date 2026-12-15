// gesture-os/grid/vue: Vue 3 composables over createGrid. The only file of the grid layer that imports 'vue'.
import {
  computed,
  getCurrentScope,
  inject,
  onScopeDispose,
  provide,
  shallowRef,
  toValue,
  watch,
  type InjectionKey,
  type MaybeRefOrGetter,
  type Ref,
  type ShallowRef,
} from 'vue'
import { createGrid, type Grid, type GridOptions, type GridTrack } from './dom.ts'
import type { GridLimits, GridMetrics, GridTile, TileBox } from './geometry.ts'

/** Injection key of the provided Grid (exported for `app.provide` and tests). */
export const gridKey: InjectionKey<Grid> = Symbol('gesture-os.grid')
/** Injection key of the app's tiles as a ref (provided with the grid). */
export const gridTilesKey: InjectionKey<Ref<readonly GridTile[]>> = Symbol('gesture-os.grid.tiles')

export interface ProvideGridOptions extends Omit<GridOptions, 'limits' | 'tiles'> {
  /** The app's plan. Pass a ref or a getter: the grid follows it. */
  tiles: MaybeRefOrGetter<readonly GridTile[]>
  limits: MaybeRefOrGetter<GridLimits>
  /** The grid element; it can also be set later with `grid.setHost()` (or follow a template ref here). */
  host?: MaybeRefOrGetter<HTMLElement | null | undefined>
  /** The gap in px, overriding `config.gap` (an app that derives it from its own unit). */
  gap?: MaybeRefOrGetter<number | null | undefined>
}

/** Creates the grid of this component subtree and provides it. Destroyed with the scope. */
export function provideGrid(options: ProvideGridOptions): Grid {
  const { tiles, limits, host, gap, ...rest } = options
  const grid = createGrid({ ...rest, tiles: toValue(tiles), limits: toValue(limits) })
  provide(gridKey, grid)
  provide(gridTilesKey, computed(() => toValue(tiles)))
  const stops = [
    watch(() => toValue(tiles), (next) => grid.setTiles(next), { flush: 'sync' }),
    watch(() => toValue(limits), (next) => grid.setLimits(next), { flush: 'sync' }),
  ]
  if (host !== undefined) stops.push(watch(() => toValue(host) ?? null, (el) => grid.setHost(el), { immediate: true, flush: 'post' }))
  if (gap !== undefined) stops.push(watch(() => toValue(gap) ?? null, (px) => grid.setGap(px), { immediate: true }))
  if (getCurrentScope()) onScopeDispose(() => { stops.forEach((stop) => stop()); grid.destroy() })
  return grid
}

function injectGrid(): Grid {
  const grid = inject(gridKey, null)
  if (!grid) throw new Error('gesture-os/grid/vue: call provideGrid() in an ancestor first')
  return grid
}

export interface UseGrid {
  grid: Grid
  /** The app's own plan, as given to `provideGrid`. */
  tiles: Ref<readonly GridTile[]>
  /** The plan to draw: the preview while a gesture runs, else the app's tiles. */
  plan: Ref<readonly GridTile[]>
  /** The preview plan, or `null`. */
  preview: ShallowRef<GridTile[] | null>
  /** The dragged tile's pointer-following box while a gesture runs, or `null`. */
  track: ShallowRef<GridTrack | null>
  /** Cell size and gap in pixels, `null` until the host is measured. */
  metrics: ShallowRef<GridMetrics | null>
  /** A pointer gesture is running. */
  busy: Ref<boolean>
}

/** Reactive view of the provided grid. Must be called in a descendant of the component that called `provideGrid`. */
export function useGrid(): UseGrid {
  const grid = injectGrid()
  const tiles = inject(gridTilesKey, null) ?? shallowRef(grid.tiles)
  const preview = shallowRef<GridTile[] | null>(grid.preview)
  const track = shallowRef<GridTrack | null>(grid.track)
  const metrics = shallowRef<GridMetrics | null>(grid.metrics)
  const plan = computed<readonly GridTile[]>(() => preview.value ?? tiles.value)
  const busy = computed(() => track.value !== null)
  const offs = [
    grid.on('preview', (p) => { preview.value = p }),
    grid.on('track', (t) => { track.value = t }),
    grid.on('metrics', (m) => { metrics.value = m }),
  ]
  if (getCurrentScope()) onScopeDispose(() => offs.forEach((off) => off()))
  return { grid, tiles, plan, preview, track, metrics, busy }
}

export interface TileParts {
  root: Ref<HTMLElement | null | undefined>
  grip?: Ref<HTMLElement | null | undefined>
  resize?: Ref<HTMLElement | null | undefined>
}

export interface UseGridTile {
  /** The tile in the plan being drawn (`null` while it is not in it). */
  tile: Ref<GridTile | null>
  /** Where to draw it: follows the pointer while this tile is dragged or resized, else its cell box; `null` until measured. */
  box: Ref<TileBox | null>
  dragging: Ref<boolean>
  resizing: Ref<boolean>
}

/**
 * Mounts a tile whenever its root element exists (so `v-if` on the root works): unmounted when the root goes away and
 * when the component or scope is disposed. Changing the grip / resize refs does not remount the root.
 */
export function useGridTile(id: MaybeRefOrGetter<string>, parts: TileParts): UseGridTile {
  const { grid, plan, track, metrics } = useGrid()
  const tile = shallowRef<GridTile | null>(null)
  const box = shallowRef<TileBox | null>(null)
  const dragging = shallowRef(false)
  const resizing = shallowRef(false)
  const refresh = () => {
    const key = toValue(id)
    const t = plan.value.find((other) => other.id === key) ?? null
    const tr = track.value
    tile.value = t
    dragging.value = !!tr && tr.id === key && tr.kind !== 'resize'
    resizing.value = !!tr && tr.id === key && tr.kind === 'resize'
    const m = metrics.value
    box.value = tr && tr.id === key ? tr.box : m && t ? grid.box(t) : null
  }
  refresh()
  const stop = watch([plan, track, metrics, () => toValue(id)], refresh, { flush: 'sync' })

  const stopMount = watch(
    () => parts.root.value,
    (root, _old, onCleanup) => {
      if (!root) return
      const unmount = grid.mount({ id: toValue(id), root, grip: parts.grip?.value ?? undefined, resize: parts.resize?.value ?? undefined })
      const follow = watch(
        () => [parts.grip?.value, parts.resize?.value] as const,
        ([grip, resize]) => unmount.update({ grip: grip ?? undefined, resize: resize ?? undefined }),
        { flush: 'post' },
      )
      onCleanup(() => { follow(); unmount() })
    },
    { flush: 'post', immediate: true },
  )
  if (getCurrentScope()) onScopeDispose(() => { stop(); stopMount() })
  return { tile, box, dragging, resizing }
}
