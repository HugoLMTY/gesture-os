import { shallowRef } from 'vue'
import type { ApiSymbol } from './contract'
import { hrefOf, moduleById, moduleByPath, moduleHref, resolve, type Module } from './registry'

export type Route =
  | { view: 'home' }
  /** `example`: the card the address leads to (`#/grid/~grid-tray`). */
  | { view: 'module'; module: Module; example?: string }
  | { view: 'symbol'; module: Module; symbol: ApiSymbol }
  /** `selection`: what the address ticks (`presence+handoff~mastok`), '' for none. */
  | { view: 'sandbox'; selection: string }
  | { view: 'missing' }

export function parse(hash: string): Route {
  const path = hash.replace(/^#\/?/, '')
  if (!path) return { view: 'home' }
  const [id, name, rest] = path.split('/')
  // Before the modules: no entry is called that.
  if (id === 'sandbox') return rest === undefined ? { view: 'sandbox', selection: decodeSafe(name ?? '') } : { view: 'missing' }
  const module = moduleById.get(id!)
  if (!module || rest !== undefined) return { view: 'missing' }
  if (!name) return { view: 'module', module }
  const wanted = decodeSafe(name)
  // No export starts with `~`: it names an example's card on the module's page.
  if (wanted.startsWith('~')) return { view: 'module', module, example: wanted.slice(1) }
  const symbol = module.byName.get(wanted)
  if (symbol) return { view: 'symbol', module, symbol }
  // A name the entry only passes on leads to the page of the one that owns it.
  const from = module.passed.get(wanted)
  const owner = from === undefined ? undefined : resolve(wanted, moduleByPath.get(from))
  return owner ? { view: 'symbol', ...owner } : { view: 'missing' }
}

/** A page's canonical address without `#/`: `null` for the home page, `undefined` for a missing one. */
export function pathOf(at: Route): string | null | undefined {
  if (at.view === 'symbol') return hrefOf(at.module, at.symbol).slice(2)
  if (at.view === 'module') return moduleHref(at.module).slice(2)
  if (at.view === 'sandbox') return at.selection ? `sandbox/${at.selection}` : 'sandbox'
  return at.view === 'home' ? null : undefined
}

function read(): Route {
  const at = parse(location.hash)
  // Led to another entry's page: the address becomes that page's.
  if (at.view === 'symbol' && location.hash.split('/')[1] !== at.module.id) location.replace(hrefOf(at.module, at.symbol))
  return at
}

function decodeSafe(value: string) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export const route = shallowRef<Route>(read())

history.scrollRestoration = 'manual'
addEventListener('hashchange', () => (route.value = read()))
