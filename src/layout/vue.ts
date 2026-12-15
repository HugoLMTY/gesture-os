// gesture-os/layout/vue: Vue 3 composables over a layout. Imports 'vue' (with panels/vue.ts, the only files that do).
import {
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
  type WatchSource,
} from 'vue'
import type { Layout } from './dom.ts'
import type { LayoutCore, LayoutView, ObstacleOptions } from './core.ts'

/** Injection key of the provided layout (exported for `app.provide` and tests). */
export const layoutKey: InjectionKey<LayoutCore> = Symbol('gesture-os.layout')

/** Provides a layout to this component subtree. The app owns it: it is not destroyed with the scope. */
export function provideLayout<T extends LayoutCore>(layout: T): T {
  provide(layoutKey, layout)
  return layout
}

function injectLayout(): LayoutCore {
  const layout = inject(layoutKey, null)
  if (!layout) throw new Error('gesture-os/layout/vue: call provideLayout() in an ancestor first')
  return layout
}

export interface UseLayout {
  layout: LayoutCore
  /** The render model, replaced whenever something visible changes (shallow: read `view.value.zones` in a template). */
  view: ShallowRef<LayoutView>
}

/** The provided layout and its view as a ref, unsubscribed with the scope. */
export function useLayout(): UseLayout {
  const layout = injectLayout()
  const view = shallowRef(layout.view())
  const off = layout.subscribe((v) => { view.value = v })
  if (getCurrentScope()) onScopeDispose(off)
  return { layout, view }
}

/**
 * Re-reads the app's state into the layout whenever the reactive things `source` reads change (`refresh()`): pass the
 * same function you gave the layout as `state`, or a list of refs. Returns the stop function.
 */
export function watchLayoutState(
  source: WatchSource | WatchSource[] | (() => unknown),
  layout: LayoutCore = injectLayout(),
): () => void {
  return watch(source as WatchSource, () => layout.refresh(), { deep: true })
}

type Registering = Pick<Layout, 'zone' | 'item' | 'trackObstacle'>
const registers = (l: LayoutCore): l is LayoutCore & Registering => typeof (l as Partial<Registering>).zone === 'function'

/** Registers the element of a zone with a DOM layout (`createLayout`) while it exists. A plain core ignores it. */
export function useLayoutZone(zone: MaybeRefOrGetter<string>, el: Ref<HTMLElement | null | undefined>): void {
  const layout = injectLayout()
  if (!registers(layout)) return
  // A list of sources, not a getter returning an array: that would be a new array, so a change, at every re-run.
  const stop = watch(
    [() => toValue(zone), el],
    ([id, element], _old, onCleanup) => {
      if (!element) return
      onCleanup(layout.zone(element, id))
    },
    { flush: 'post', immediate: true },
  )
  if (getCurrentScope()) onScopeDispose(stop)
}

/** Registers the element of an item with a DOM layout while it exists: its tap, hold and doubleTap (and drag, for an item with `drag: true`) are emitted. */
export function useLayoutItem(
  item: MaybeRefOrGetter<string>,
  el: Ref<HTMLElement | null | undefined>,
  zone?: MaybeRefOrGetter<string | undefined>,
): void {
  const layout = injectLayout()
  if (!registers(layout)) return
  const stop = watch(
    [() => toValue(item), el, () => (zone === undefined ? undefined : toValue(zone))],
    ([id, element, zoneId], _old, onCleanup) => {
      if (!element) return
      onCleanup(layout.item(element, id, zoneId))
    },
    { flush: 'post', immediate: true },
  )
  if (getCurrentScope()) onScopeDispose(stop)
}

/**
 * Tracks an element of the app that is not a layout zone (its own sheet, a band) as an obstacle (`layout.trackObstacle`)
 * while it is mounted and the ref is set: zones lose the room it covers. A plain core ignores it.
 */
export function useLayoutObstacle(
  id: MaybeRefOrGetter<string>,
  el: Ref<HTMLElement | null | undefined>,
  options?: MaybeRefOrGetter<ObstacleOptions | undefined>,
): void {
  const layout = injectLayout()
  if (!registers(layout)) return
  const stop = watch(
    [() => toValue(id), el, () => { const o = options === undefined ? undefined : toValue(options); return o?.edge }, () => { const o = options === undefined ? undefined : toValue(options); return o?.insets }],
    ([name, element, edge, insets], _old, onCleanup) => {
      if (!element) return
      onCleanup(layout.trackObstacle(name, element, { ...(edge !== undefined ? { edge } : {}), ...(insets !== undefined ? { insets } : {}) }))
    },
    { flush: 'post', immediate: true },
  )
  if (getCurrentScope()) onScopeDispose(stop)
}
