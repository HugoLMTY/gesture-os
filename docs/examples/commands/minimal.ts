declare function save(): void
// ---8<---
import { createCommands, attachKeys } from 'gesture-os'

const os = createCommands({
  bindings: { save: ['key:Mod+S'] },          // Mod: ⌘ on macOS, Ctrl elsewhere
})
os.command('save', () => save())              // the function, under a name

attachKeys(window, os)                        // without this, no key arrives
