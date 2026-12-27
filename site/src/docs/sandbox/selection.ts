/** What is ticked: what it takes with it, and how it is written in the address. */
import { ORDER, type Brick, type Selection } from './contract.ts'

const rank = (id: string) => (ORDER.indexOf(id) + 1 || ORDER.length + 1) - 1
const byOrder = (a: string, b: string) => rank(a) - rank(b) || a.localeCompare(b)

/**
 * The ids of the project, needed ones included, in order; and for each visible brick another one needs, who needs it
 * (it shows as ticked and cannot be unticked).
 */
export function resolveBricks(selection: Selection, bricks: Brick[]) {
  const known = new Map(bricks.map((b) => [b.id, b]))
  const found = new Set<string>()
  const add = (id: string) => {
    const brick = known.get(id)
    if (!brick || found.has(id)) return
    found.add(id)
    brick.needs?.forEach(add)
  }
  selection.bricks.forEach(add)
  const ids = [...found].sort(byOrder)
  const held = new Map<string, string[]>()
  for (const id of ids)
    for (const need of known.get(id)!.needs ?? []) {
      if (known.get(need) && !known.get(need)!.hidden && need !== id) held.set(need, [...(held.get(need) ?? []), id])
    }
  return { ids, held }
}

/** `presence+handoff~mastok~relay`; the default flavour and link are not written. */
export function formatSelection({ bricks, flavour, link }: Selection): string {
  // Nothing ticked is written too: an empty address means the preset bricks.
  const list = [...bricks].sort(byOrder).join('+') || 'none'
  return [list, flavour === 'mastok' ? 'mastok' : '', link === 'relay' ? 'relay' : ''].filter(Boolean).join('~')
}

export function parseSelection(text: string): Selection {
  const [list = '', ...flags] = text.split('~')
  return {
    bricks: [...new Set(list.split('+').filter((id) => /^[a-z-]+$/.test(id) && id !== 'none'))],
    flavour: flags.includes('mastok') ? 'mastok' : 'core',
    link: flags.includes('relay') ? 'relay' : 'tabs',
  }
}
