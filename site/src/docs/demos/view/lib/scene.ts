// The page of the view demos: a few boxes on a ground, seen by a three.js camera, drawn only when something changes.
import { BoxGeometry, Color, GridHelper, Mesh, MeshLambertMaterial, AmbientLight, DirectionalLight, PerspectiveCamera, Plane, Raycaster, Scene, Vector2, Vector3, WebGLRenderer } from 'three'
import type { V3, ViewCamera, ViewPose } from 'gesture-os/view'
import type { DemoStage } from '../../define'

export const START: ViewPose = { pos: [6, 11, 8.5], target: [0, 0, 0] }

export function createView(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(2, devicePixelRatio))
  const scene = new Scene()
  const camera = new PerspectiveCamera(45, 1, 0.1, 500)
  const target = new Vector3(...START.target)
  camera.position.set(...START.pos)
  camera.lookAt(target)

  const light = new DirectionalLight(0xffffff, 2)
  light.position.set(5, 10, 3)
  scene.add(light, new AmbientLight(0xffffff, 1.2))
  let grid = new GridHelper(60, 60)
  scene.add(grid)

  const boxes = [
    [-3, 1, 1.5, 2],
    [0, 2, -1.5, 4],
    [3, 0.75, 1, 1.5],
    [-1.5, 0.5, 3.5, 1],
  ].map(([x, y, z, height]) => {
    const mesh = new Mesh(new BoxGeometry(1.8, height, 1.8), new MeshLambertMaterial())
    mesh.position.set(x!, y!, z!)
    scene.add(mesh)
    return mesh
  })
  let marked: Mesh | null = null
  let special: Mesh | null = null

  const draw = () => renderer.render(scene, camera)

  /** The colours are the page's tokens, read again when the theme changes. */
  function paint() {
    const css = getComputedStyle(document.body)
    const color = (name: string) => new Color(css.getPropertyValue(name).trim())
    for (const mesh of boxes) mesh.material.color.copy(color(mesh === marked ? '--primary' : mesh === special ? '--destructive' : '--muted-foreground'))
    scene.remove(grid)
    grid.dispose()
    grid = new GridHelper(60, 60, color('--ring'), color('--border'))
    scene.add(grid)
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height) return
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    draw()
  }

  paint()
  resize()
  new ResizeObserver(resize).observe(canvas)
  new MutationObserver(() => {
    paint()
    draw()
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] })

  // Turning about a far point can swing the boxes out of sight: a double click brings them back.
  canvas.addEventListener('dblclick', () => {
    setPose(START)
    draw()
  })

  const raycaster = new Raycaster()
  const aim = (x: number, y: number) => {
    const box = canvas.getBoundingClientRect()
    raycaster.setFromCamera(new Vector2(((x - box.left) / box.width) * 2 - 1, -((y - box.top) / box.height) * 2 + 1), camera)
    return { origin: raycaster.ray.origin.toArray() as V3, dir: raycaster.ray.direction.toArray() as V3 }
  }
  const hit = (x: number, y: number) => {
    aim(x, y)
    const found = raycaster.intersectObjects(boxes)[0]
    return found ? { mesh: found.object as Mesh<BoxGeometry, MeshLambertMaterial>, point: found.point.toArray() as V3 } : null
  }
  const pose = (): ViewPose => ({ pos: camera.position.toArray() as V3, target: target.toArray() as V3 })
  const setPose = (p: ViewPose) => {
    camera.position.set(...p.pos)
    target.set(...p.target)
    camera.lookAt(target)
    camera.updateMatrixWorld()
  }
  /** A `ViewCamera` for the examples that bring none: every change is drawn. */
  const viewCamera: ViewCamera = {
    pose,
    setPose: (p) => {
      setPose(p)
      draw()
    },
    ray: aim,
    anchor: (x, y) => {
      const found = hit(x, y)
      if (found) return found.point
      const { origin, dir } = aim(x, y)
      const t = dir[1] < 0 ? -origin[1] / dir[1] : 20
      return [origin[0] + dir[0] * t, origin[1] + dir[1] * t, origin[2] + dir[2] * t]
    },
  }

  /** Moves a box along the ground under a pointer until it is released: what "that press is yours" means. */
  function dragBox(mesh: Mesh, pointerId: number) {
    const level = new Plane(new Vector3(0, 1, 0), -mesh.position.y)
    const at = new Vector3()
    let offset: Vector3 | null = null
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return
      aim(e.clientX, e.clientY)
      if (!raycaster.ray.intersectPlane(level, at)) return
      offset ??= mesh.position.clone().sub(at)
      mesh.position.copy(at.add(offset))
      draw()
    }
    const end = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', end)
      removeEventListener('pointercancel', end)
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', end)
    addEventListener('pointercancel', end)
  }

  return {
    renderer,
    scene,
    camera,
    target,
    raycaster,
    boxes,
    draw,
    pose,
    setPose,
    viewCamera,
    hit,
    dragBox,
    /** The box drawn in the accent colour (the selection). */
    mark(mesh: Mesh | null) {
      marked = mesh
      paint()
      draw()
    },
    /** A box drawn apart from the others (one that can be moved). */
    single(mesh: Mesh) {
      special = mesh
      paint()
      draw()
    },
  }
}

export const viewCss = `
  .demo { display: flex; flex-direction: column; gap: 10px; height: 100%; }
  .hint { margin: 0; color: var(--muted-foreground); font-size: 13px; }
  .stage { position: relative; flex: 1; min-height: 0; }
  .stage > canvas { position: absolute; inset: 0; width: 100%; height: 100%; border: 1px solid var(--border); border-radius: 12px; touch-action: none; cursor: grab; }
`

export const viewHtml = (hint: string, extra = '', over = '') => `<div class="demo"><p class="hint">${hint}</p>${extra}<div class="stage"><canvas></canvas>${over}</div></div>`

export const viewHint = (t: DemoStage['t']) =>
  t('Drag to turn, use the wheel or two fingers to zoom, drag with the right button to move.', 'Glissez pour tourner, molette ou deux doigts pour zoomer, glissez avec le bouton droit pour déplacer.') + t(' Double-click to come back.', ' Double-cliquez pour revenir.')

/** A press released where it started. */
export function onTap(el: HTMLElement, tap: (e: PointerEvent) => void) {
  let from: { x: number; y: number; id: number } | null = null
  el.addEventListener('pointerdown', (e) => (from = e.button === 0 ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null))
  el.addEventListener('pointerup', (e) => {
    if (from && from.id === e.pointerId && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 6) tap(e)
    from = null
  })
}
