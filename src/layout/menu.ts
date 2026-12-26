// Context menus: the pure parts (shortcut labels, targets). The state of an open menu lives in the core (`layout.menu`).

/** What a context menu is about: the thing under the pointer. `data` feeds the conditions as `target.<key>`. */
export interface MenuTarget {
  type: string
  id?: string
  data?: Record<string, unknown>
}

const isMac = (): boolean => {
  const nav = (globalThis as { navigator?: { platform?: string; userAgent?: string } }).navigator
  return /Mac/.test(`${nav?.platform ?? ''} ${nav?.userAgent ?? ''}`)
}

const MAC_SYMBOLS: Readonly<Record<string, string>> = { mod: '⌘', meta: '⌘', cmd: '⌘', command: '⌘', alt: '⌥', option: '⌥', shift: '⇧', ctrl: '⌃', control: '⌃' }
const MAC_ORDER = ['⌃', '⌥', '⇧', '⌘']
const PC_NAMES: Readonly<Record<string, string>> = { mod: 'Ctrl', meta: 'Meta', cmd: 'Meta', command: 'Meta', alt: 'Alt', option: 'Alt', shift: 'Shift', ctrl: 'Ctrl', control: 'Ctrl' }
const MAC_KEYS: Readonly<Record<string, string>> = {
  enter: '↩', escape: '⎋', backspace: '⌫', delete: '⌦', tab: '⇥', arrowup: '↑', arrowdown: '↓', arrowleft: '←', arrowright: '→', space: 'Space',
}

/**
 * A canonical key (`Mod+Shift+Z`, as `key` of an item) written for people: on macOS with symbols and no separator
 * (`⇧⌘Z`), elsewhere with names (`Ctrl+Shift+Z`). `mac` defaults to what `navigator` says (false without one).
 * An empty or non-string key gives `''`.
 */
export function formatKey(key: string, opts: { mac?: boolean } = {}): string {
  if (typeof key !== 'string' || key.trim() === '') return ''
  const mac = opts.mac ?? isMac()
  const parts = key.split('+').map((p) => p.trim())
  // a trailing "+" is the key itself ("Mod++")
  let main = parts.pop() ?? ''
  if (main === '' && parts.length > 0 && parts[parts.length - 1] === '') { parts.pop(); main = '+' }
  const mods = parts.filter((p) => p !== '')
  const keyName = main.length === 1 ? main.toUpperCase() : main
  if (mac) {
    const symbols = mods.map((m) => MAC_SYMBOLS[m.toLowerCase()] ?? m)
    symbols.sort((a, b) => MAC_ORDER.indexOf(a) - MAC_ORDER.indexOf(b))
    return `${symbols.join('')}${MAC_KEYS[main.toLowerCase()] ?? keyName}`
  }
  return [...mods.map((m) => PC_NAMES[m.toLowerCase()] ?? m), keyName].join('+')
}

/**
 * A captured pointer (`attach`) makes the capturing element the event's target: the element under the pointer, when it is
 * inside that target, is the one meant. Any other event keeps its own target.
 */
function pointedAt(native: unknown): unknown {
  const e = native as { target?: unknown; clientX?: unknown; clientY?: unknown } | null | undefined
  const target = e?.target as {
    contains?: (n: unknown) => boolean
    getRootNode?: () => { elementFromPoint?: (x: number, y: number) => unknown }
  } | null | undefined
  if (typeof e?.clientX !== 'number' || typeof e.clientY !== 'number' || typeof target?.contains !== 'function') return target
  try {
    const under = target.getRootNode?.().elementFromPoint?.(e.clientX, e.clientY)
    return under && target.contains(under) ? under : target
  } catch { return target }
}

/** The target an element stands for: the nearest `[data-gos-target]` (its value is the type, `data-gos-id` the id). SSR-safe. */
export function targetOfEvent(native: unknown): MenuTarget | null {
  const el = pointedAt(native) as
    { closest?: (sel: string) => { getAttribute(name: string): string | null } | null } | null | undefined
  if (!el || typeof el.closest !== 'function') return null
  let hit: { getAttribute(name: string): string | null } | null = null
  try { hit = el.closest('[data-gos-target]') } catch { return null }
  if (!hit) return null
  const type = hit.getAttribute('data-gos-target')
  if (!type) return null
  const id = hit.getAttribute('data-gos-id')
  return id ? { type, id } : { type }
}
