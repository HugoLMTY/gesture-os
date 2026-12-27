// The entries of menu items that a key can reach, shared by `checkLayout` (spec.ts) and `bindings()` (core.ts). Pure, and
// not part of the public entry point.
import type { ItemRef, ItemSpec } from './spec.ts'

/** An entry a key can use by itself: not a menu, a header or a note, and nothing that needs a second step. */
export const bindableEntry = (def: ItemSpec): boolean =>
  (def.type === 'action' || def.type === 'toggle' || def.type === 'tool' || def.type === 'panel' || def.type === 'value') &&
  def.confirm !== true && def.input === undefined

/**
 * The bindable entries under the menu item `root`, through its static `items` and those of its submenus (a `provider` is
 * not walked). An entry, or a submenu with everything under it, is left out when `open` says no.
 */
export function entriesUnder(items: Readonly<Record<string, ItemSpec>>, root: string, open: (def: ItemSpec) => boolean): string[] {
  const out: string[] = []
  const walk = (refs: readonly ItemRef[], trail: ReadonlySet<string>) => {
    for (const id of refs.flat()) {
      const def = items[id]
      if (!def || !open(def)) continue   // a separator ("|") is no item
      if (def.type === 'menu') { if (def.items && !trail.has(id)) walk(def.items, new Set([...trail, id])) }
      else if (bindableEntry(def)) out.push(id)
    }
  }
  const top = items[root]
  if (top?.type === 'menu' && top.items) walk(top.items, new Set([root]))
  return out
}
