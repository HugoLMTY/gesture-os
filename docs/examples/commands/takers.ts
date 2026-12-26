import type { Commands } from 'gesture-os'
declare const os: Commands
declare const selection: { length: number; clear(): void }
declare function closePanel(): void
// ---8<---
// bindings: { "deselect": ["key:Escape"], "close": ["key:Escape"] }

os.command('deselect', () => {
  if (selection.length === 0) return false    // not taken: the next candidate is asked
  selection.clear()
}, { priority: 1 })                           // asked first

os.command('close', () => closePanel())
