import { shallowRef } from 'vue'
import type { ApiSymbol } from './contract'
import { moduleById, type Module } from './registry'

export type Route =
  | { view: 'home' }
  | { view: 'module'; module: Module }
  | { view: 'symbol'; module: Module; symbol: ApiSymbol }
  | { view: 'missing' }

function parse(hash: string): Route {
  const path = hash.replace(/^#\/?/, '')
  if (!path) return { view: 'home' }
  const [id, name, rest] = path.split('/')
  const module = moduleById.get(id!)
  if (!module || rest !== undefined) return { view: 'missing' }
  if (!name) return { view: 'module', module }
  const symbol = module.byName.get(decodeSafe(name))
  return symbol ? { view: 'symbol', module, symbol } : { view: 'missing' }
}

function decodeSafe(value: string) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export const route = shallowRef<Route>(parse(location.hash))

history.scrollRestoration = 'manual'
addEventListener('hashchange', () => (route.value = parse(location.hash)))
