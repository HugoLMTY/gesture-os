import type { Commands } from 'gesture-os'
declare const os: Commands
declare const stageEl: HTMLElement
// ---8<---
import { createApps, PROFILES } from 'gesture-os/apps'

const apps = createApps({ profile: PROFILES.wall, commands: os })

apps.register({
  id: 'clock',
  name: 'Clock',
  claims: ['key:Space'],                                // what the application keeps for itself when in front
  mount(el, ctx) {
    const timer = setInterval(() => (el.textContent = new Date().toLocaleTimeString()), 1000)
    const off = ctx.command('clock.toggle', () => true) // answers only while the application is active
    return {
      pause: () => clearInterval(timer),
      unmount: () => { clearInterval(timer); off() },
    }
  },
})

const opened = apps.open('clock')
apps.attach('clock', stageEl)                           // without createAppStage: you give the element
await opened
