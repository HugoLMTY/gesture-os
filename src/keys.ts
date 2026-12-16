// Keyboard adapter: keydown events on a window or an element become `os.key(...)` calls.
// Testable under node with a tiny fake target (addEventListener / removeEventListener only).
import type { Commands } from './commands.ts'

export interface AttachKeysOptions {
  filter?: (ev: KeyboardEvent) => boolean   // false = ignore this keydown
  preventDefault?: boolean                  // default true: preventDefault when a command/value took the key
  editable?: boolean                        // default false: ignore keys typed in input, textarea, select, [contenteditable]
}

const BARE_MODIFIERS = ['Shift', 'Control', 'Alt', 'Meta', 'AltGraph']

/** A keydown typed in a field: input, textarea, select or an element with `contenteditable`. */
export const isEditable = (t: unknown): boolean => {
  const el = t as { tagName?: string; isContentEditable?: boolean } | null
  if (!el || typeof el !== 'object') return false
  return el.isContentEditable === true || ['INPUT', 'TEXTAREA', 'SELECT'].includes((el.tagName ?? '').toUpperCase())
}

/** Wire a keydown target to a Commands instance. Returns detach. */
export function attachKeys(target: EventTarget, os: Commands, opts: AttachKeysOptions = {}): () => void {
  const prevent = opts.preventDefault ?? true
  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.isComposing || BARE_MODIFIERS.includes(ev.key)) return
    if (!opts.editable && isEditable(ev.target)) return
    if (opts.filter && !opts.filter(ev)) return
    let key = ev.key
    // AZERTY: the digit row types symbols; the physical key says which digit it is
    if (typeof ev.code === 'string' && !/^[A-Za-z0-9]$/.test(key)) {
      const m = /^Digit(\d)$/.exec(ev.code)
      if (m) key = m[1]
    }
    const taken = os.key({
      key, code: ev.code, repeat: ev.repeat, native: ev,
      mods: { shift: !!ev.shiftKey, ctrl: !!ev.ctrlKey, alt: !!ev.altKey, meta: !!ev.metaKey },
    })
    if (taken && prevent) ev.preventDefault()
  }
  target.addEventListener('keydown', onKeyDown as EventListener)
  return () => target.removeEventListener('keydown', onKeyDown as EventListener)
}
