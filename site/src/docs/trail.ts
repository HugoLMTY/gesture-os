import { shallowRef, watch } from 'vue'
import { parse, pathOf, route } from './route'
import { parseTrail, stepTrail, type TrailState } from './trail-core'

// The tab's own: two tabs follow two trails, and closing one forgets its trail.
const KEY = 'gesture-os.docs.trail'

function stored() {
  try {
    return sessionStorage.getItem(KEY)
  } catch {
    return null
  }
}

function store({ trail: path, ahead }: TrailState) {
  try {
    if (path.length || ahead.length) sessionStorage.setItem(KEY, JSON.stringify({ trail: path, ahead }))
    else sessionStorage.removeItem(KEY)
  } catch {
    // Without storage the trail lives in memory.
  }
}

export const trail = shallowRef<TrailState>(parseTrail(stored(), (path) => pathOf(parse(`#/${path}`)) === path))

/** The hash of the link just followed inside a page. */
let pending: string | undefined

function followed(event: MouseEvent) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return undefined
  const link = (event.target as Element).closest?.('a[href]')
  if (!(link instanceof HTMLAnchorElement) || (link.target && link.target !== '_self')) return undefined
  if (!link.closest('.s-main') || link.closest('[data-trail-jump]')) return undefined
  const here = link.origin === location.origin && link.pathname === location.pathname && link.search === location.search
  return here && link.hash.startsWith('#/') ? link.hash : undefined
}

document.addEventListener('click', (event) => (pending = followed(event)), { capture: true })

function step(follow: boolean) {
  const path = pathOf(route.value)
  // A missing page leaves the trail as it is.
  if (path === undefined) return
  trail.value = stepTrail(trail.value, path, follow)
  store(trail.value)
}

watch(route, () => {
  const follow = pending !== undefined && pending === location.hash
  pending = undefined
  step(follow)
})
step(false)
