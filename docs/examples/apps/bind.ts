import type { Apps } from 'gesture-os/apps'
declare const apps: Apps
declare const sceneEl: HTMLElement
declare function buildScene(el: HTMLElement, state: unknown): { pause(): void; resume(): void; camera(): unknown; dispose(): void }
// ---8<---
apps.register({ id: 'viewer', name: 'Viewer' })      // no `mount`: you draw it

await Promise.race([apps.open('viewer'), null])      // `starting` until an instance is bound
const ctx = apps.context('viewer')!                  // the same ctx `mount` receives
apps.attach('viewer', sceneEl)                       // so that ctx.box() measures this element
const scene = buildScene(sceneEl, ctx.state)
apps.bind('viewer', {
  pause: () => scene.pause(),
  resume: () => scene.resume(),
  snapshot: () => scene.camera(),
  unmount: () => scene.dispose(),
})                                                   // `active`

// when you drop the drawing yourself: snapshot() is read first, unmount() is not called
apps.bind('viewer', null)
scene.dispose()
