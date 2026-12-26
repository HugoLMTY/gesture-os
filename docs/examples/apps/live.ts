import type { Presence } from 'gesture-os/presence'
declare const presence: Presence                    // your createPresence() on a transport
// ---8<---
import { createApps } from 'gesture-os/apps'
import { createPlaces, type Places } from 'gesture-os/presence'

let places: Places
const apps = createApps({ places: { app: (id) => places.app(id) } })   // the two need each other
places = createPlaces({ presence, apps })                              // reads which application is in front

apps.register({
  id: 'notes',
  name: 'Notes',
  mount(el, ctx) {
    const live = ctx.live                                  // null without `places`
    el.onpointermove = (e) => live?.cursor({ x: e.offsetX / el.clientWidth, y: e.offsetY / el.clientHeight })
    el.onpointerleave = () => live?.cursor(null)
    const draft = live?.channel<{ text: string }>('draft')  // closed when the application is unmounted
    draft?.on('state', ({ state }) => (el.textContent = state.text ?? ''))
    el.onclick = () => draft?.set({ text: `${live?.here().length} screens` })
    return { unmount() {} }
  },
})
