import type { Apps } from 'gesture-os/apps'
import type { Commands } from 'gesture-os'
declare const apps: Apps                 // made with `createApps({ commands: os })`
declare const os: Commands
declare const hint: HTMLElement
// ---8<---
apps.register({
  id: 'player',
  name: 'Player',
  claims: ['key:Space'],                 // kept for itself while it is in front
  mount(el, ctx) {
    let playing = false
    // answers only while this run is active, and is removed at unmount
    ctx.command('media.toggle', () => { playing = !playing; el.textContent = playing ? '▶' : '⏸'; return true })
    return { unmount() {} }
  },
})

// a shortcut of your own stands aside for the application in front
os.command('search.open', (e) => (e.trigger && apps.claimed(e.trigger) ? false : true))

apps.on('claims', ({ claims }) => {      // the front changed, an embed started or stopped, or `claims` were updated
  hint.textContent = claims.length ? `Kept by the application: ${claims.join(', ')}` : ''
})
