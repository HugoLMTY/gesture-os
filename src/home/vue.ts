// gesture-os/home/vue: Vue 3 composables over createHome. The only file of the home layer that imports 'vue'.
import { getCurrentScope, inject, onScopeDispose, provide, shallowRef, type InjectionKey, type ShallowRef } from 'vue'
import type { PageDef } from '../pages/core.ts'
import { createHome, type Home, type HomeOptions } from './core.ts'
import type { HomeDoc, HomeTile } from './doc.ts'

/** Injection key of the provided Home (exported for `app.provide` and tests). */
export const homeKey: InjectionKey<Home> = Symbol('gesture-os.home')

const isHome = (v: unknown): v is Home => typeof (v as Home | null)?.activate === 'function' && typeof (v as Home | null)?.propose === 'function'

/** Provides the home of this component subtree: a controller you made (you destroy it), or one created here from options
 *  and destroyed with the scope. */
export function provideHome(options: HomeOptions | Home): Home {
  const owned = !isHome(options)
  const home = isHome(options) ? options : createHome(options)
  provide(homeKey, home)
  if (owned && getCurrentScope()) onScopeDispose(() => home.destroy())
  return home
}

export interface UseHome {
  home: Home
  doc: ShallowRef<HomeDoc>
  /** The pages shown. */
  list: ShallowRef<readonly PageDef[]>
  current: ShallowRef<string | null>
  landscape: ShallowRef<boolean>
  /** The tiles of a page (default the current one) in the current orientation. Reads the refs above: use it in a template or a computed. */
  tiles(page?: string): HomeTile[]
}

/** Reactive view of the provided home. Must be called in a descendant of the component that called `provideHome`. */
export function useHome(): UseHome {
  const home = inject(homeKey, null)
  if (!home) throw new Error('gesture-os/home/vue: call provideHome() in an ancestor first')
  const doc = shallowRef<HomeDoc>(home.doc)
  const list = shallowRef<readonly PageDef[]>(home.pages.list)
  const current = shallowRef<string | null>(home.pages.current)
  const landscape = shallowRef(home.landscape)
  const offs = [
    home.on('doc', (e) => { doc.value = e.doc; list.value = home.pages.list }),
    home.on('view', (e) => { current.value = e.current; landscape.value = e.landscape }),
    home.pages.on('list', () => { list.value = home.pages.list }),
  ]
  if (getCurrentScope()) onScopeDispose(() => offs.forEach((off) => off()))
  const tiles = (page?: string): HomeTile[] => {
    void doc.value; void landscape.value; void current.value   // so a render or a computed that calls it follows them
    return home.tiles(page)
  }
  return { home, doc, list, current, landscape, tiles }
}
