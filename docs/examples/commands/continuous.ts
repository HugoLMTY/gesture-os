import type { Commands } from 'gesture-os'
declare const os: Commands
declare const view: {
  camera(): unknown
  orbit(dx: number, dy: number): void
  restore(camera: unknown): void
  reset(): void
}
// ---8<---
// bindings: { "orbit": ["mouse:drag", "touch:drag", "key:Home"] }

os.command('orbit', {
  start: (e) => { e.data.from = view.camera() },      // return false to leave the drag to another
  move: (e) => view.orbit(e.gesture!.dx, e.gesture!.dy),
  end: (e) => { if (e.cancelled) view.restore(e.data.from) },
  run: () => view.reset(),                            // a key, a button or os.run
})
