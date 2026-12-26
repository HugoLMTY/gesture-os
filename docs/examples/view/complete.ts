import type { V3, ViewPose } from 'gesture-os/view'
declare const canvas: HTMLCanvasElement
declare const resetButton: HTMLButtonElement
declare const panToggle: HTMLInputElement
declare const scene3d: {
  pose(): ViewPose
  setPose(p: ViewPose): void                            // moves the camera and updates its matrix
  ray(x: number, y: number): { origin: V3; dir: V3 }
  pick(x: number, y: number): { point: V3; movable: boolean } | null
  boxes(): { min: V3; max: V3 }[]
  selection(): V3 | null
  render(): void
}
// ---8<---
import { bubbleOf, checkViewConfig, createViewNav, dot, normalize, pivotInBubble, rayAtDepth, resolveViewConfig, sub, type V3 as Point } from 'gesture-os/view'

const HOME: ViewPose = scene3d.pose()

// --- settings and pose, kept between visits
const read = <T>(key: string): T | null => {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null } catch { return null }
}
const write = (key: string, value: unknown) => {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* private mode, full */ }
}
const settings = read<{ view?: { drag?: 'rotate' | 'pan' } }>('view.settings') ?? {}
for (const warning of checkViewConfig(settings)) console.warn(warning)
const saved = read<ViewPose>('view.pose')
if (saved) scene3d.setPose(saved)

// --- the point a gesture holds
let depth = 20
function anchor(x: number, y: number): Point {
  const { origin, dir } = scene3d.ray(x, y)
  const { pos, target } = scene3d.pose()
  const forward = normalize(sub(target, pos))
  const hit = scene3d.pick(x, y)
  if (hit) {
    depth = dot(sub(hit.point, pos), forward)
    return hit.point
  }
  const bubble = bubbleOf(scene3d.boxes())
  return bubble ? pivotInBubble(origin, dir, bubble) : rayAtDepth(pos, forward, dir, depth)
}

canvas.style.touchAction = 'none'
const nav = createViewNav(canvas, { pose: scene3d.pose, setPose: scene3d.setPose, ray: scene3d.ray, anchor }, {
  config: () => resolveViewConfig(settings),
  allow: (g) => !(g.kind === 'drag' && g.button === 0 && scene3d.pick(g.x, g.y)?.movable),
  pivot: () => scene3d.selection(),
  maxDistance: () => 500,
  onChange: () => scene3d.render(),
  onEnd: () => write('view.pose', scene3d.pose()),
})

panToggle.checked = resolveViewConfig(settings).drag === 'pan'
panToggle.onchange = () => {
  settings.view = { ...settings.view, drag: panToggle.checked ? 'pan' : 'rotate' }
  write('view.settings', settings)
}
resetButton.onclick = () => {
  nav.stop()
  scene3d.setPose(HOME)
  scene3d.render()
  write('view.pose', HOME)
}
addEventListener('pagehide', () => write('view.pose', scene3d.pose()))   // the wheel calls no onEnd

// --- leaving: nav.destroy()
