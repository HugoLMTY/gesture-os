/** The breadcrumb, without Vue nor DOM: the pages reached by following links inside pages. */
export interface TrailState {
  /** From the first page to the current one, as canonical addresses without `#/`. */
  trail: string[]
  /** Pages cut off by going back, nearest first: the browser's Forward takes them again. */
  ahead: string[]
}

export const EMPTY_TRAIL: TrailState = { trail: [], ahead: [] }
export const MAX_TRAIL = 12

/** `path`: the page's canonical address without `#/` (`layout/MLayoutItem`), `null` for the home page.
 *  `follow`: the person pressed a link inside the content of the page they were on. */
export function stepTrail(state: TrailState, path: string | null, follow: boolean): TrailState {
  if (path === null) return EMPTY_TRAIL
  const { trail, ahead } = state
  const at = trail.indexOf(path)
  if (at >= 0) return { trail: trail.slice(0, at + 1), ahead: [...trail.slice(at + 1), ...ahead].slice(0, MAX_TRAIL) }
  const longer = () => [...trail, path].slice(-MAX_TRAIL)
  if (follow) return { trail: longer(), ahead: [] }
  if (ahead[0] === path) return { trail: longer(), ahead: ahead.slice(1) }
  return { trail: [path], ahead: [] }
}

/** Reads what was stored; anything malformed, or a path `known` refuses, is dropped. Never throws. */
export function parseTrail(text: string | null, known: (path: string) => boolean): TrailState {
  try {
    const stored = JSON.parse(text ?? 'null') as Partial<Record<keyof TrailState, unknown>> | null
    const paths = (list: unknown) =>
      Array.isArray(list) ? [...new Set(list.filter((p): p is string => typeof p === 'string' && known(p)))] : []
    return { trail: paths(stored?.trail).slice(-MAX_TRAIL), ahead: paths(stored?.ahead).slice(0, MAX_TRAIL) }
  } catch {
    return EMPTY_TRAIL
  }
}
