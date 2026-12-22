import {
  CanvasTexture, CircleGeometry, Color, DirectionalLight, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, NeutralToneMapping, Object3D,
  PCFShadowMap, PerspectiveCamera, PMREMGenerator, PointLight, Scene, SRGBColorSpace, Vector3, WebGLRenderer, type Texture,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

/** A set of the hidden day: what is on the table, and where each thing goes at each beat. */
export interface Set3D {
  scene: Scene
  camera: PerspectiveCamera
  springs: Springs
  /** Gives every spring its target. Called when the beat changes. */
  pose: (beat: string) => void
  /** What no spring does: a wire that hangs, a light that flickers. `idle` only grows while the page is not paused. */
  tick?: (dt: number, idle: number) => void
  /** Things the page puts a label on. */
  marks?: Record<string, Object3D>
}

// ---- motion
type Vec = { x: number; y: number; z: number }
interface Spring {
  now: number
  to: number
  speed: number
  /** How fast it gets there, in 1/s. */
  pull: number
  wait: number
  put: (value: number) => void
}

/** Critically damped springs: things start softly, arrive softly, and take a new target without a jolt. */
export class Springs {
  private all = new Map<string, Spring>()

  value(key: string, to: number, put: (value: number) => void, { pull = 5, wait = 0 } = {}) {
    const known = this.all.get(key)
    if (!known) {
      this.all.set(key, { now: to, to, speed: 0, pull, wait: 0, put })
      put(to)
    } else if (known.to !== to) Object.assign(known, { to, pull, wait })
  }
  move(key: string, thing: Object3D, position?: [number, number, number], turn?: [number, number, number], options?: { pull?: number; wait?: number }) {
    const set = (part: string, target: Vec, list?: number[]) =>
      list?.forEach((n, i) => {
        const axis = (['x', 'y', 'z'] as const)[i]!
        this.value(`${key}.${part}.${axis}`, n, (v) => (target[axis] = v), options)
      })
    set('p', thing.position, position)
    set('r', thing.rotation, turn)
  }
  step(dt: number) {
    for (const s of this.all.values()) {
      if (s.wait > 0) {
        s.wait -= dt
        continue
      }
      const gap = s.now - s.to
      const push = (s.speed + s.pull * gap) * dt
      const fade = Math.exp(-s.pull * dt)
      s.speed = (s.speed - s.pull * push) * fade
      s.now = s.to + (gap + push) * fade
      s.put(s.now)
    }
  }
  jump() {
    for (const s of this.all.values()) {
      Object.assign(s, { now: s.to, speed: 0, wait: 0 })
      s.put(s.to)
    }
  }
}

// ---- one renderer for every canvas of the page
let renderer: WebGLRenderer | undefined
let room: Texture

/** Undefined where the browser has no WebGL: the page then keeps its words and its labels. */
export function studio() {
  if (renderer) return renderer
  try {
    renderer = new WebGLRenderer({ alpha: true, antialias: true })
  } catch {
    return
  }
  renderer.toneMapping = NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.localClippingEnabled = true
  const maker = new PMREMGenerator(renderer)
  room = maker.fromScene(new RoomEnvironment(), 0.03).texture
  maker.dispose()
  return renderer
}

export function shoot(set: Set3D, canvas: HTMLCanvasElement) {
  const { width, height } = canvas
  if (!renderer || !width || !height) return
  renderer.setPixelRatio(1)
  // Growing only: a new size throws the buffers away, and several canvases share them.
  const size = renderer.domElement
  if (size.width < width || size.height < height) renderer.setSize(Math.max(size.width, width), Math.max(size.height, height), false)
  renderer.setViewport(0, 0, width, height)
  renderer.setScissor(0, 0, width, height)
  renderer.setScissorTest(true)
  renderer.clear()
  renderer.render(set.scene, set.camera)
  const page = canvas.getContext('2d')!
  page.clearRect(0, 0, width, height)
  page.drawImage(size, 0, size.height - height, width, height, 0, 0, width, height)
}

/** A table lit from the upper left, with a cold light behind. */
export function table({ eye = [0, 3.6, 13], look = [0, 0.9, 0], floor = true }: { eye?: number[]; look?: number[]; floor?: boolean } = {}) {
  const scene = new Scene()
  scene.environment = room
  scene.environmentIntensity = 0.75
  const camera = new PerspectiveCamera(30, 1000 / 520, 0.5, 60)
  camera.position.fromArray(eye)
  camera.lookAt(new Vector3().fromArray(look))

  const key = new DirectionalLight('#fff1dc', 2.9)
  key.position.set(-5, 9, 6)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.radius = 5
  key.shadow.normalBias = 0.02
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 6, bottom: -6, near: 1, far: 24 })
  const rim = new PointLight('#8fd4ff', 130, 0, 2)
  rim.position.set(4.5, 4, -5)
  scene.add(key, rim)

  if (floor) {
    const top = new Mesh(new CircleGeometry(9, 72), new MeshStandardMaterial({ color: '#1c2b40', roughness: 0.62, metalness: 0.1, transparent: true, alphaMap: fade() }))
    top.rotation.x = -Math.PI / 2
    top.receiveShadow = true
    scene.add(top)
  }
  return { scene, camera }
}

/** The table has no edge: it goes out into the page. */
function fade() {
  return paint(256, 256, (c) => {
    const light = c.createRadialGradient(128, 128, 20, 128, 128, 126)
    light.addColorStop(0, '#fff')
    light.addColorStop(0.45, '#999')
    light.addColorStop(1, '#000')
    c.fillStyle = light
    c.fillRect(0, 0, 256, 256)
  })
}

export function paint(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  Object.assign(canvas, { width, height })
  draw(canvas.getContext('2d')!)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

// ---- matter
export const SUN = new Color('#f2f54a')
export const matter = {
  acetate: () => new MeshPhysicalMaterial({ color: '#1b1e26', roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.18 }),
  steel: () => new MeshStandardMaterial({ color: '#c9d0d8', roughness: 0.25, metalness: 1 }),
  gold: () => new MeshStandardMaterial({ color: '#e2b45a', roughness: 0.3, metalness: 1 }),
  chip: () => new MeshStandardMaterial({ color: '#17191d', roughness: 0.55 }),
  /** Printed plastic: matt, with a trace of its layers. */
  print: () => new MeshStandardMaterial({ color: SUN, roughness: 0.55, bumpMap: layers(), bumpScale: 0.6 }),
  /** A plan that nobody has made yet. */
  plan: () => new MeshPhysicalMaterial({ color: '#7fd8ff', roughness: 0.1, transparent: true, opacity: 0.2, clearcoat: 1, depthWrite: false }),
}
function layers() {
  const lines = paint(4, 8, (c) => {
    c.fillStyle = '#fff'
    c.fillRect(0, 0, 4, 8)
    c.fillStyle = '#777'
    c.fillRect(0, 0, 4, 3)
  })
  lines.wrapS = lines.wrapT = 1000
  lines.repeat.set(1, 16)
  return lines
}

/** Everything in it casts a shadow and takes the ones of the others. */
export function solid<T extends Object3D>(thing: T) {
  thing.traverse((o) => o instanceof Mesh && Object.assign(o, { castShadow: true, receiveShadow: true }))
  return thing
}
export function group(...things: Object3D[]) {
  const all = new Group()
  if (things.length) all.add(...things)
  return all
}
export function mark(parent: Object3D, x: number, y: number, z: number) {
  const point = new Object3D()
  point.position.set(x, y, z)
  parent.add(point)
  return point
}
