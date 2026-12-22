import {
  CanvasTexture, Color, DirectionalLight, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, NeutralToneMapping, Object3D,
  PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Scene, ShadowMaterial, SRGBColorSpace, Vector3, WebGLRenderer, type Texture,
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

/** The view of Teardown and Foundry: a dark room, a grid on the ground, a light from the upper left. */
export function room3D({ eye = [0, 3.6, 13], look = [0, 0.9, 0], grid = true }: { eye?: number[]; look?: number[]; grid?: boolean } = {}) {
  const scene = new Scene()
  scene.environment = room
  scene.environmentIntensity = 0.8
  const camera = new PerspectiveCamera(30, 1, 0.5, 80)
  camera.position.fromArray(eye)
  camera.lookAt(new Vector3().fromArray(look))

  const key = new DirectionalLight('#fff6ea', 2.6)
  key.position.set(-5, 9, 6)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.radius = 5
  key.shadow.normalBias = 0.02
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 6, bottom: -6, near: 1, far: 24 })
  const rim = new PointLight('#bfe2ff', 60, 0, 2)
  rim.position.set(4.5, 4, -5)
  scene.add(key, rim)

  const shade = new Mesh(new PlaneGeometry(40, 40), new ShadowMaterial({ opacity: 0.4 }))
  shade.rotation.x = -Math.PI / 2
  shade.receiveShadow = true
  scene.add(shade)
  if (grid) {
    const lines = new Mesh(new PlaneGeometry(44, 44), new MeshBasicMaterial({ map: squares(), transparent: true, depthWrite: false }))
    lines.rotation.x = -Math.PI / 2
    lines.position.y = -0.01
    scene.add(lines)
  }
  return { scene, camera }
}

/** Squares that go out before the horizon, every fifth line a little brighter. */
function squares() {
  const size = 4096
  const cells = 60
  const texture = paint(size, size, (c) => {
    for (let i = 0; i <= cells; i++) {
      c.fillStyle = i % 5 ? 'rgb(150 170 180 / 0.3)' : 'rgb(170 190 200 / 0.5)'
      const at = (i / cells) * (size - 2)
      c.fillRect(at, 0, 2, size)
      c.fillRect(0, at, size, 2)
    }
    const fade = c.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.42)
    fade.addColorStop(0, '#000')
    fade.addColorStop(1, 'transparent')
    c.globalCompositeOperation = 'destination-in'
    c.fillStyle = fade
    c.fillRect(0, 0, size, size)
  })
  texture.anisotropy = 16
  return texture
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

const spot = new Vector3()
/** A point in front of the camera, at that place of a picture of that shape. */
export function inPicture(camera: PerspectiveCamera, x: number, y: number, shape = 700 / 430): [number, number, number] {
  const eye = camera.clone()
  eye.aspect = shape
  eye.updateProjectionMatrix()
  eye.updateMatrixWorld()
  return new Vector3(x * 2 - 1, 1 - y * 2, 0.9).unproject(eye).toArray()
}
/** The point where a finger, a mouse or a stick acts: it goes somewhere, or stays on a thing that moves. */
export class Tip {
  readonly all = new Object3D()
  private held = 0
  constructor(private springs: Springs) {}
  pose(at: [number, number, number], { hold = false, pull = 4 } = {}) {
    this.springs.move('tip', this.all, at, undefined, { pull })
    this.springs.value('tip.hold', hold ? 1 : 0, (v) => (this.held = v), { pull: hold ? 9 : 5 })
  }
  /** Called at each tick, after the springs. */
  follow(thing: Object3D) {
    if (this.held > 0.001) this.all.position.lerp(thing.getWorldPosition(spot), this.held)
  }
}
