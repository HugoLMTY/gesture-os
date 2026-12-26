declare const app: { focus: boolean; tool: 'select' | 'wire' }
declare function pick(): void
declare function connect(): void
// ---8<---
import { createCommands } from 'gesture-os'

const os = createCommands({
  state: () => ({ focus: app.focus, tool: app.tool }),
  bindings: {
    pick: [{ trigger: 'mouse:tap', when: '!tool:wire' }],
    connect: [{ trigger: 'mouse:tap', when: ['tool:wire', 'focus'] }],
  },
})
os.command('pick', () => pick(), { when: (e) => !e.mods.alt })   // a function, on the registration
os.command('connect', () => connect())
