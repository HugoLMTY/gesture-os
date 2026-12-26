import type { Home } from 'gesture-os/home'
declare const home: Home
// ---8<---
import { attachKeys, createCommands } from 'gesture-os'
import { homeCommands } from 'gesture-os/home'

const os = createCommands({
  bindings: {                                                // none are added for you
    'home.next': ['key:ArrowRight'],
    'home.prev': ['key:ArrowLeft'],
    'home.show': ['key:Escape'],
  },
})
const off = homeCommands(home, os, { choice: true })         // also home.go, home.tile.close and the choice home.page
attachKeys(window, os)

os.run('home.go', { id: 'music' })

export const stop = () => off()
