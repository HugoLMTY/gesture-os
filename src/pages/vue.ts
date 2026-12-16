// gesture-os/pages/vue: Vue 3 composables over createPages. The only file of the pages layer that imports 'vue'.
import { getCurrentScope, inject, onScopeDispose, provide, shallowRef, type InjectionKey, type ShallowRef } from 'vue'
import { createPages, type PageDef, type Pages, type PagesDrag, type PagesOptions } from './core.ts'

/** Injection key of the provided Pages (exported for `app.provide` and tests). */
export const pagesKey: InjectionKey<Pages> = Symbol('gesture-os.pages')

const isPages = (v: PagesOptions | Pages): v is Pages => typeof (v as Pages).go === 'function' && typeof (v as Pages).on === 'function'

/** Provides the pages of this component subtree: a controller you made (you destroy it), or one created here from
 *  options and destroyed with the scope. */
export function providePages(options: PagesOptions | Pages = {}): Pages {
  const owned = !isPages(options)
  const pages = isPages(options) ? options : createPages(options)
  provide(pagesKey, pages)
  if (owned && getCurrentScope()) onScopeDispose(() => pages.destroy())
  return pages
}

export interface UsePages {
  pages: Pages
  /** The pages shown. */
  list: ShallowRef<readonly PageDef[]>
  /** The id of the current page, or `null`. */
  current: ShallowRef<string | null>
  /** Rank of the current page in `list`; -1 without a page. */
  index: ShallowRef<number>
  /** The track drag: `offset` in pages, positive towards the next page. */
  drag: ShallowRef<PagesDrag>
}

/** Reactive view of the provided pages. Must be called in a descendant of the component that called `providePages`. */
export function usePages(): UsePages {
  const pages = inject(pagesKey, null)
  if (!pages) throw new Error('gesture-os/pages/vue: call providePages() in an ancestor first')
  const list = shallowRef<readonly PageDef[]>(pages.list)
  const current = shallowRef<string | null>(pages.current)
  const index = shallowRef(pages.index)
  const drag = shallowRef<PagesDrag>(pages.drag)
  const offs = [
    pages.on('list', () => { list.value = pages.list; index.value = pages.index }),
    pages.on('change', () => { current.value = pages.current; index.value = pages.index }),
    pages.on('drag', () => { drag.value = pages.drag }),
  ]
  if (getCurrentScope()) onScopeDispose(() => offs.forEach((off) => off()))
  return { pages, list, current, index, drag }
}
