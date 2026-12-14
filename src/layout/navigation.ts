// Navigation by hand, keyboard or MCP: the commands that drive the layout's focus, and their default bindings.
// The focus itself lives in the core (core.ts); this file is only the commands layer on top of it.
import type { BindingsLayer } from '../bindings.ts'
import type { Commands, CommandEvent } from '../commands.ts'
import type { LayoutCore } from './core.ts'

/** The hand gestures that drive the navigation, as the plan writes them. They come with `gesture-os/hands`. */
export const LAYOUT_NAV_BINDINGS: BindingsLayer = {
  'layout:focus': ['hand:fistHold', 'hand:pinchHold'],
  'layout:next': ['hand:moveRight', 'hand:moveDown'],
  'layout:prev': ['hand:moveLeft', 'hand:moveUp'],
  'layout:zone': ['hand:flick'],
  'layout:activate': ['hand:pinch'],
  'layout:exit': ['hand:open'],
}

const NAVIGATING = 'layout.navigating'
const keyWhile = (trigger: string) => ({ trigger, when: NAVIGATING })

/** The keys of the navigation. All of them need `when: layout.navigating`, so they never take a key outside it. */
export const LAYOUT_KEY_BINDINGS: BindingsLayer = {
  'layout:next': [keyWhile('key:ArrowRight'), keyWhile('key:ArrowDown')],
  'layout:prev': [keyWhile('key:ArrowLeft'), keyWhile('key:ArrowUp')],
  'layout:zone': [keyWhile('key:Tab'), keyWhile('key:Shift+Tab')],
  'layout:activate': [keyWhile('key:Enter'), keyWhile('key:Space')],
  'layout:exit': [keyWhile('key:Escape')],
}

/** Both: what the layout's own commands instance binds by default. `resolveBindings(LAYOUT_BINDINGS, mine)` for yours. */
export const LAYOUT_BINDINGS: BindingsLayer = {
  ...LAYOUT_NAV_BINDINGS,
  'layout:next': [...(LAYOUT_NAV_BINDINGS['layout:next'] ?? []), ...(LAYOUT_KEY_BINDINGS['layout:next'] ?? [])],
  'layout:prev': [...(LAYOUT_NAV_BINDINGS['layout:prev'] ?? []), ...(LAYOUT_KEY_BINDINGS['layout:prev'] ?? [])],
  'layout:zone': [...(LAYOUT_NAV_BINDINGS['layout:zone'] ?? []), ...(LAYOUT_KEY_BINDINGS['layout:zone'] ?? [])],
  'layout:activate': [...(LAYOUT_NAV_BINDINGS['layout:activate'] ?? []), ...(LAYOUT_KEY_BINDINGS['layout:activate'] ?? [])],
  'layout:exit': [...(LAYOUT_NAV_BINDINGS['layout:exit'] ?? []), ...(LAYOUT_KEY_BINDINGS['layout:exit'] ?? [])],
}

export type LayoutNavigation = Pick<LayoutCore, 'focusStart' | 'next' | 'prev' | 'nextZone' | 'prevZone' | 'activate' | 'exit'>

/**
 * Registers `layout:focus`, `layout:next`, `layout:prev`, `layout:zone`, `layout:activate` and `layout:exit`. Every one
 * but `layout:focus` is "not taken" (returns false) outside navigation, so a hand binding on `hand:pinch` or `hand:open`
 * still reaches the app's own commands. `layout:zone` goes back with Shift held (or `args.back`). Returns the
 * unregister function. The layout's own commands instance does this by itself.
 */
export function layoutCommands(layout: LayoutNavigation, commands: Commands): () => void {
  const priority = 100
  const zoneArg = (e: CommandEvent) => (typeof e.args.zone === 'string' ? e.args.zone : undefined)
  const off = [
    commands.command('layout:focus', (e) => layout.focusStart(zoneArg(e)), { label: 'Navigate the menus', priority }),
    commands.command('layout:next', () => layout.next(), { label: 'Next menu item', priority }),
    commands.command('layout:prev', () => layout.prev(), { label: 'Previous menu item', priority }),
    commands.command('layout:zone', (e) => (e.mods.shift || e.args.back === true ? layout.prevZone() : layout.nextZone()),
      { label: 'Next menu zone', priority }),
    commands.command('layout:activate', (e) => layout.activate({ source: e.source, at: e.at, mods: e.mods, native: e.native, actor: e.actor }),
      { label: 'Activate the focused item', priority }),
    commands.command('layout:exit', () => layout.exit(), { label: 'Leave the menu navigation', priority }),
  ]
  return () => { for (const u of off) u() }
}
