// gesture-os/apps/vue: Vue 3 composables over createApps. The only file of the apps layer that imports 'vue'.
import {
  computed, getCurrentInstance, getCurrentScope, inject, onMounted, onScopeDispose, provide, ref, shallowRef, toValue, watch,
  type ComputedRef, type InjectionKey, type MaybeRefOrGetter, type Ref, type ShallowRef,
} from 'vue'
import { createApps, type AppContext, type AppPlace, type AppPlaceGrab, type AppPlaceGrabOptions, type AppDefinition, type AppInstance, type AppRun, type AppState, type Apps, type AppsOptions } from './core.ts'
import type { ScreenProfile } from './profile.ts'

/** Injection key of the provided Apps (exported for `app.provide` and tests). */
export const appsKey: InjectionKey<Apps<any>> = Symbol('gesture-os.apps')
/** Injection key of the run an application component draws (see `provideAppRun`). */
export const appRunKey: InjectionKey<string> = Symbol('gesture-os.apps.run')

const isApps = (v: unknown): v is Apps<any> => typeof (v as Apps | null)?.open === 'function' && typeof (v as Apps | null)?.on === 'function'

/** Provides the applications of this component subtree: a controller you made (you destroy it), or one created here from
 *  options and destroyed with the scope. */
export function provideApps<X = unknown>(options: AppsOptions<X> | Apps<X> = {}): Apps<X> {
  const owned = !isApps(options)
  const apps = isApps(options) ? (options as Apps<X>) : createApps<X>(options as AppsOptions<X>)
  provide(appsKey, apps)
  if (owned && getCurrentScope()) onScopeDispose(() => apps.destroy())
  return apps
}

function injectApps(): Apps<any> {
  const apps = inject(appsKey, null)
  if (!apps) throw new Error('gesture-os/apps/vue: call provideApps() in an ancestor first')
  return apps
}

export interface UseApps {
  apps: Apps<any>
  /** The registered applications. */
  list: ShallowRef<readonly AppDefinition<any, any>[]>
  /** The front runs, the most recent first. */
  runs: ShallowRef<readonly AppRun[]>
  /** The runs of every other role. */
  embeds: ShallowRef<readonly AppRun[]>
  /** The run in front, or `null`. */
  front: ShallowRef<string | null>
  switcher: ShallowRef<boolean>
  profile: ShallowRef<ScreenProfile>
}

/** Reactive view of the provided applications. Must be called in a descendant of the component that called `provideApps`. */
export function useApps(): UseApps {
  const apps = injectApps()
  const list = shallowRef<readonly AppDefinition<any, any>[]>(apps.list())
  const runs = shallowRef<readonly AppRun[]>(apps.runs())
  const embeds = shallowRef<readonly AppRun[]>(apps.embeds())
  const front = shallowRef<string | null>(apps.front())
  const switcher = shallowRef(apps.switcher)
  const profile = shallowRef<ScreenProfile>(apps.profile)
  const offs = [
    apps.on('list', (l) => { list.value = l }),
    apps.on('runs', (r) => { runs.value = r; embeds.value = apps.embeds() }),
    apps.on('front', (e) => { front.value = e.front }),
    apps.on('switcher', (on) => { switcher.value = on }),
    apps.on('profile', (p) => { profile.value = p }),
  ]
  if (getCurrentScope()) onScopeDispose(() => offs.forEach((off) => off()))
  return { apps, list, runs, embeds, front, switcher, profile }
}

/** Says which run the components below draw: `useAppRun()` reads it. */
export function provideAppRun(run: string): void {
  provide(appRunKey, run)
}

export interface UseAppRun {
  run: string
  /** The run's state; `null` once it is gone. */
  state: ShallowRef<AppState | null>
  active: ComputedRef<boolean>
  /** What `apps.context(run)` gives (state kept, box, commands); read again at every change of the run. */
  context: ShallowRef<AppContext<unknown, any> | null>
}

export interface UseAppRunOptions {
  /** The element the run lives in: attached to the core (so `ctx.box()` works) while it is set. */
  el?: MaybeRefOrGetter<HTMLElement | null | undefined>
}

const noop = () => undefined

/**
 * For an application drawn by the renderer (a definition with no `mount`): binds `hooks` as the run's instance when the
 * component is mounted and unbinds it when it goes (the core then keeps the state it needs). `hooks.unmount` is optional.
 * Must be called in a descendant of the component that called `provideAppRun`; throws otherwise (a component that is sure
 * to be drawn by an application keeps its types simple). A component that can also be drawn outside one uses
 * `useAppRunOrNull`.
 */
export function useAppRun(hooks: Partial<AppInstance> = {}, o: UseAppRunOptions = {}): UseAppRun {
  const apps = injectApps()
  const run = inject(appRunKey, null)
  if (typeof run !== 'string') throw new Error('gesture-os/apps/vue: call provideAppRun() in an ancestor first')
  return bindRun(apps, run, hooks, o)
}

/**
 * Like `useAppRun`, but safe outside an application: `null` when no `provideAppRun` (or no `provideApps`) is above this
 * component, and nothing is bound. The component then draws itself as a plain one (a widget on a page, a story).
 */
export function useAppRunOrNull(hooks: Partial<AppInstance> = {}, o: UseAppRunOptions = {}): UseAppRun | null {
  const apps = inject(appsKey, null)
  const run = inject(appRunKey, null)
  if (!apps || typeof run !== 'string') return null
  return bindRun(apps, run, hooks, o)
}

function bindRun(apps: Apps<any>, run: string, hooks: Partial<AppInstance>, o: UseAppRunOptions): UseAppRun {
  const find = () => [...apps.runs(), ...apps.embeds()].find((r) => r.run === run)
  const state = shallowRef<AppState | null>(find()?.state ?? null)
  const context = shallowRef<AppContext<unknown, any> | null>(apps.context(run))
  const refresh = () => { state.value = find()?.state ?? null; context.value = apps.context(run) }
  const offs = [apps.on('runs', refresh), apps.on('state', (e) => { if (e.run === run) refresh() })]

  let bound = false
  const bind = () => {
    if (bound) return
    bound = true
    apps.bind(run, { ...hooks, unmount: hooks.unmount ?? noop })
    refresh()
  }
  const unbind = () => {
    if (!bound) return
    bound = false
    apps.bind(run, null)
  }
  if (getCurrentInstance()) onMounted(bind)
  else bind()

  let stopEl: (() => void) | null = null
  if (o.el !== undefined) {
    stopEl = watch(() => toValue(o.el) ?? null, (el, _old, onCleanup) => {
      if (!el) return
      apps.attach(run, el)
      onCleanup(() => apps.attach(run, null))
    }, { flush: 'post', immediate: true })
  }
  if (getCurrentScope()) onScopeDispose(() => { stopEl?.(); unbind(); refresh(); offs.forEach((off) => off()) })
  return { run, state, active: computed(() => state.value === 'active'), context }
}

export interface UseAppPlace {
  /** The element of the host to draw the zone in while it is out of the application's own element, else `null`. */
  el: ShallowRef<HTMLElement | null>
  out: Ref<boolean>
  /** The host would take the zone out now. */
  can: Ref<boolean>
  grab(o: AppPlaceGrabOptions): AppPlaceGrab | null
  home(): boolean
}

/**
 * A zone of the application's layout that the host may draw elsewhere (`ctx.place(zone)`), kept up to date and released with
 * the scope. Like `useAppRunOrNull`, safe outside an application: `el` stays `null`, `can` false, `grab` and `home` do nothing.
 */
export function useAppPlace(zone: string): UseAppPlace {
  const apps = inject(appsKey, null)
  const run = inject(appRunKey, null)
  const here = (): AppPlace | null => (apps && typeof run === 'string' ? apps.context(run)?.place(zone) ?? null : null)
  const el = shallowRef<HTMLElement | null>(null)
  const out = ref(false)
  const can = ref(false)
  const read = () => {
    const p = here()
    el.value = p?.el ?? null
    out.value = p?.out ?? false
    can.value = p?.can() ?? false
  }
  read()
  const off = here()?.on(read)
  if (getCurrentScope()) onScopeDispose(() => off?.())
  return { el, out, can, grab: (o) => here()?.grab(o) ?? null, home: () => here()?.home() ?? false }
}
