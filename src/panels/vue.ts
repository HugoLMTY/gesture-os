// gesture-os/panels/vue: Vue 3 composables over createPanels. The only file of the package that imports 'vue'.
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
  type Directive,
} from 'vue'
import { createPanels, markObstacle, markOpener, type Panel, type Panels, type PanelsOptions } from './dom.ts'
import type { PanelDef, PanelObstacleOptions, PanelState } from './store.ts'
import type { Rect } from './geometry.ts'

/** Injection key of the provided Panels (exported for `app.provide` and tests). */
export const panelsKey: InjectionKey<Panels> = Symbol('gesture-os.panels')

/** A plain copy of a panel at one moment: what a template needs to list panels (a menu, a toolbar...). */
export interface PanelSnapshot {
  id: string
  def: PanelDef
  state: PanelState
  rect: Rect
}

const snapshotOf = (p: Panel): PanelSnapshot => ({ id: p.id, def: p.def, state: p.state, rect: p.rect })

/** Creates the panels of this component subtree (one per host zone) and provides them. Destroyed with the scope. */
export function providePanels(options: PanelsOptions = {}): Panels {
  const panels = createPanels(options)
  provide(panelsKey, panels)
  if (getCurrentScope()) onScopeDispose(() => panels.destroy())
  return panels
}

function injectPanels(): Panels {
  const panels = inject(panelsKey, null)
  if (!panels) throw new Error('gesture-os/panels/vue: call providePanels() in an ancestor first')
  return panels
}

export interface UsePanels {
  panels: Panels
  /** The draft differs from the saved layout. */
  dirty: Ref<boolean>
  /** Some panel has a chosen position that rearrange() would clear. */
  canRearrange: Ref<boolean>
  /** Every defined panel (id, def, state, rect), refreshed on each change. */
  list: Ref<PanelSnapshot[]>
}

/** Reactive view of the provided panels, for toolbars and menus (save / revert / rearrange, a list of toggles). */
export function usePanels(): UsePanels {
  const panels = injectPanels()
  const dirty = shallowRef(panels.dirty)
  const canRearrange = shallowRef(panels.canRearrange)
  const list = shallowRef<PanelSnapshot[]>(panels.list().map(snapshotOf))
  const refresh = () => {
    canRearrange.value = panels.canRearrange
    list.value = panels.list().map(snapshotOf)
  }
  const offs = [
    panels.on('dirty', (v) => { dirty.value = v }),
    panels.on('change', refresh),
    panels.on('arranged', refresh),
  ]
  if (getCurrentScope()) onScopeDispose(() => offs.forEach((off) => off()))
  return { panels, dirty, canRearrange, list }
}

export interface PanelParts {
  root: Ref<HTMLElement | null | undefined>
  bar?: Ref<HTMLElement | null | undefined>
  resize?: Ref<HTMLElement | null | undefined>
  content?: Ref<HTMLElement | null | undefined>
}

export interface UsePanel {
  panel: Panel
  /** The panel state, replaced on every change (shallow: read `state.value.collapsed` in a template). */
  state: ShallowRef<PanelState>
  /**
   * The element of the page to draw the root in while the panel is out (`def.place`, `providePanels({ place })`), else null. The
   * root is not moved for you: `<Teleport :to="outEl" :disabled="!outEl">` around it. `state.value.out` follows.
   */
  outEl: ShallowRef<HTMLElement | null>
}

/**
 * Defines a panel and mounts it whenever its root element exists (so `v-if` on the root works): the controller is
 * unmounted when the root goes away and when the component or scope is disposed. Changing the bar / resize / content
 * refs (a handle shown only while expanded...) does not remount the root. The panel id must stay the same.
 */
export function usePanel(def: MaybeRefOrGetter<PanelDef>, parts: PanelParts): UsePanel {
  const panels = injectPanels()
  const first = toValue(def)
  const panel = panels.define(first)
  const state = shallowRef<PanelState>(panel.state)
  const outEl = shallowRef<HTMLElement | null>(panel.outEl)
  const offChange = panel.on('change', (s) => {
    state.value = s
    if (outEl.value !== panel.outEl) outEl.value = panel.outEl
  })

  watch(
    () => toValue(def),
    (next) => {
      if (next.id !== panel.id) {
        console.warn(`gesture-os/panels/vue: the id of a panel cannot change (${panel.id} -> ${next.id}); ignored`)
        return
      }
      panels.define(next)
    },
  )

  watch(
    () => parts.root.value,
    (root, _old, onCleanup) => {
      if (!root) return
      const unmount = panel.mount({
        root,
        bar: parts.bar?.value ?? undefined,
        resize: parts.resize?.value ?? undefined,
        content: parts.content?.value ?? undefined,
        reparent: false, // a `<Teleport>` moves the root: Vue keeps its own nodes
      })
      // The refs of the parts are set in the same patch as the root, but they may come and go later (v-if).
      const stop = watch(
        () => [parts.bar?.value, parts.resize?.value, parts.content?.value] as const,
        ([bar, resize, content]) => unmount.update({ bar: bar ?? undefined, resize: resize ?? undefined, content: content ?? undefined }),
        { flush: 'post' },
      )
      onCleanup(() => {
        stop()
        // The root going away (v-if, unmount: a leave transition may still be running) keeps its place and look;
        // the root replaced by another one while the panel lives is cleaned.
        const replaced = !!parts.root.value && parts.root.value !== root
        unmount({ keepStyles: !replaced })
      })
    },
    { flush: 'post', immediate: true },
  )

  if (getCurrentScope()) onScopeDispose(offChange)
  return { panel, state, outEl }
}

/** What `usePanelObstacle` and `v-panel-obstacle` take: `false` = not an obstacle (now), `true` or nothing = defaults. */
export type PanelObstacleValue = boolean | PanelObstacleOptions | null | undefined

const optionsOf = (v: PanelObstacleValue): PanelObstacleOptions | null =>
  v === false ? null : v === true || v === null || v === undefined ? {} : { ...v }
/** Every option `markObstacle` reads: a change of any one marks the element again. */
const obstacleKey = (o: PanelObstacleOptions) => JSON.stringify([o.gap, o.snap, o.pass])
const sameOptions = (a: PanelObstacleOptions | null, b: PanelObstacleOptions | null) =>
  a === b || (!!a && !!b && obstacleKey(a) === obstacleKey(b))

/**
 * Marks an element of this component as an obstacle for every panels controller (`markObstacle`) while the ref is set
 * and `options` is not `false`: no panel covers it, a drag slides around it and sticks to it. No `providePanels` needed
 * above: it can be called in the component that provides the panels, or anywhere else.
 */
export function usePanelObstacle(el: Ref<HTMLElement | null | undefined>, options?: MaybeRefOrGetter<PanelObstacleValue>): void {
  const stop = watch(
    [el, () => { const o = optionsOf(options === undefined ? undefined : toValue(options)); return o && obstacleKey(o) }],
    ([element], _old, onCleanup) => {
      const o = optionsOf(options === undefined ? undefined : toValue(options))
      if (!element || !o) return
      onCleanup(markObstacle(element, o))
    },
    { flush: 'post', immediate: true },
  )
  if (getCurrentScope()) onScopeDispose(stop)
}

const DIRECTIVE_MARK = '__gosPanelObstacle'
interface Marked { options: PanelObstacleOptions | null; unmark: (() => void) | null }
type MarkedElement = HTMLElement & { [DIRECTIVE_MARK]?: Marked }

/**
 * `v-panel-obstacle`: no panel covers this element (`markObstacle`). `v-panel-obstacle="{ gap: 12, snap: false }"` sets
 * the options, `v-panel-obstacle="false"` turns it off. Register it (`app.directive('panel-obstacle', vPanelObstacle)`)
 * or use it as `vPanelObstacle` in `<script setup>`.
 */
export const vPanelObstacle: Directive<HTMLElement, PanelObstacleValue> = {
  mounted(el, binding) {
    const options = optionsOf(binding.value)
    ;(el as MarkedElement)[DIRECTIVE_MARK] = { options, unmark: options ? markObstacle(el, options) : null }
  },
  updated(el, binding) {
    const marked = (el as MarkedElement)[DIRECTIVE_MARK]
    const options = optionsOf(binding.value)
    if (!marked || sameOptions(marked.options, options)) return
    marked.unmark?.()
    marked.options = options
    marked.unmark = options ? markObstacle(el, options) : null
  },
  beforeUnmount(el) {
    const marked = (el as MarkedElement)[DIRECTIVE_MARK]
    marked?.unmark?.()
    delete (el as MarkedElement)[DIRECTIVE_MARK]
  },
}

/** What `usePanelOpener` and `v-panel-opener` take: the id of the panel the element opens; `false`, `null` or `''`: none now. */
export type PanelOpenerValue = string | false | null | undefined

const openerId = (v: PanelOpenerValue): string | null => (typeof v === 'string' && v !== '' ? v : null)

/**
 * Marks an element of this component as what opens the panel `id` again (`markOpener`) while the ref is set: the panel
 * counts as reopenable, so three quick Escape presses may close it. No `providePanels` needed above.
 */
export function usePanelOpener(el: Ref<HTMLElement | null | undefined>, id: MaybeRefOrGetter<PanelOpenerValue>): void {
  const stop = watch(
    [el, () => openerId(toValue(id))],
    ([element, panel], _old, onCleanup) => {
      if (!element || !panel) return
      onCleanup(markOpener(element, panel))
    },
    { flush: 'post', immediate: true },
  )
  if (getCurrentScope()) onScopeDispose(stop)
}

const DIRECTIVE_OPENER = '__gosPanelOpener'
interface Opening { id: string | null; unmark: (() => void) | null }
type OpenerElement = HTMLElement & { [DIRECTIVE_OPENER]?: Opening }

/**
 * `v-panel-opener="'layers'"`: this element (a button of a toolbar or a menu) opens the panel `layers` again, so three
 * quick Escape presses may close that panel (`markOpener`). It does not wire the click. `false` or `null`: not now.
 * Register it (`app.directive('panel-opener', vPanelOpener)`) or use it as `vPanelOpener` in `<script setup>`.
 */
export const vPanelOpener: Directive<HTMLElement, PanelOpenerValue> = {
  mounted(el, binding) {
    const id = openerId(binding.value)
    ;(el as OpenerElement)[DIRECTIVE_OPENER] = { id, unmark: id ? markOpener(el, id) : null }
  },
  updated(el, binding) {
    const opening = (el as OpenerElement)[DIRECTIVE_OPENER]
    const id = openerId(binding.value)
    if (!opening || opening.id === id) return
    opening.unmark?.()
    opening.id = id
    opening.unmark = id ? markOpener(el, id) : null
  },
  beforeUnmount(el) {
    ;(el as OpenerElement)[DIRECTIVE_OPENER]?.unmark?.()
    delete (el as OpenerElement)[DIRECTIVE_OPENER]
  },
}
