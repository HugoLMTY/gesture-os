import type { Apps } from 'gesture-os/apps'
declare const apps: Apps
declare function startTicking(tick: () => void): () => void          // returns the function that stops
declare function drawThumbnail(n: number): string                    // a data:image/… URL
// ---8<---
apps.register({
  id: 'counter',
  name: 'Counter',
  keepAlive: true,                                       // the default; false: suspended when it leaves the front
  mount(el, ctx) {
    let n = (ctx.state as number | undefined) ?? 0       // what snapshot() gave the last time
    const tick = () => (el.textContent = String(++n))
    let stop = startTicking(tick)
    return {
      pause: () => stop(),                               // another application came in front, or home
      resume: () => (stop = startTicking(tick)),
      snapshot: () => n,                                 // kept when the run is suspended
      thumbnail: () => drawThumbnail(n),                 // asked when the run is paused
      unmount: () => stop(),
    }
  },
})

await apps.open('counter')      // true: the run is `active`
apps.home()                     // `paused`: still mounted, `apps.front()` is null
await apps.open('counter')      // `active` again
apps.home()
await apps.suspend('counter')   // `suspended`: snapshot(), unmount(); opening it again gives the state back
await apps.close('counter')     // gone, and its state with it
