// Which examples a module page walks through. Plain data and functions: the build's reader, the page and the tests.

export interface WalkExample {
  /** `grid/tray`: a file of docs/examples. */
  id: string
  /** The heading of the guide it sits under, `backticks` marking code. */
  heading: string
  /** That heading's anchor on GitHub. */
  anchor: string
  /** The first sentence written under the heading; on the first example of a heading only. */
  note?: string
}

export interface GuideWalk {
  title: string
  examples: WalkExample[]
}

export interface WalkGroup {
  guide: string
  title: string
  examples: WalkExample[]
}

/**
 * The rule. `wanted` is a module's `examples`, else its `guide`. Each entry is either a guide (`grid`, `grid.md`: all
 * its examples) or one example (`grid/vue`), taken from the guide of its folder, else from the first guide that shows
 * it. Guides come in the order they are first named, examples in their guide's order, each example once.
 */
export function walkOf(wanted: string[], guides: Record<string, GuideWalk>): WalkGroup[] {
  const order: string[] = []
  const picked = new Map<string, Set<string> | 'all'>()
  const take = (guide: string, id?: string) => {
    if (!picked.has(guide)) order.push(guide)
    const had = picked.get(guide)
    if (id === undefined) picked.set(guide, 'all')
    else if (had !== 'all') picked.set(guide, (had ?? new Set<string>()).add(id))
  }
  const shows = (guide: string, id: string) => guides[guide]?.examples.some((e) => e.id === id)
  for (const entry of wanted) {
    if (!entry.includes('/')) {
      take(entry.endsWith('.md') ? entry : `${entry}.md`)
      continue
    }
    const own = `${entry.split('/')[0]}.md`
    const guide = shows(own, entry) ? own : Object.keys(guides).find((file) => shows(file, entry))
    if (guide) take(guide, entry)
  }
  const listed = new Set<string>()
  return order.flatMap((guide) => {
    const walk = guides[guide]
    const only = picked.get(guide)!
    const examples = (walk?.examples ?? []).filter((e) => (only === 'all' || only.has(e.id)) && !listed.has(e.id))
    for (const e of examples) listed.add(e.id)
    return examples.length ? [{ guide, title: walk!.title, examples }] : []
  })
}

/** The card of an example on the page: its element id, and the end of its address (`#/grid/~grid-tray`). */
export const cardId = (id: string) => id.replace('/', '-')
