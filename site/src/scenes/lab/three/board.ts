import { BoxGeometry, BufferGeometry, CapsuleGeometry, CubicBezierCurve3, CylinderGeometry, InstancedMesh, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, SphereGeometry, TubeGeometry, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { group, matter, paint, solid } from './kit'

const box = (w: number, h: number, d: number, r = 0.03) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, h / 2, d / 2, w / 2))

/** A board that exists nowhere: a few chips, and the tracks between them. */
export function board(width: number, depth: number) {
  const tracks = paint(1024, Math.round((1024 * depth) / width), (c) => {
    const { width: w, height: h } = c.canvas
    c.fillStyle = '#2a86c8'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#4fa5de'
    c.lineWidth = 5
    for (let i = 0; i < 26; i++) {
      const [x, y] = [((i * 97) % 100) / 100, ((i * 61) % 100) / 100]
      const long = 60 + ((i * 53) % 150)
      c.beginPath()
      c.moveTo(x * w, y * h)
      c.lineTo(x * w + long, y * h)
      c.lineTo(x * w + long + 40, y * h + (i % 2 ? 40 : -40))
      c.lineTo(x * w + long + 130, y * h + (i % 2 ? 40 : -40))
      c.stroke()
      c.fillStyle = '#e8e4d2'
      c.beginPath()
      c.arc(x * w, y * h, 8, 0, 7)
      c.fill()
    }
  })
  const plate = new Mesh(new BoxGeometry(width, 0.07, depth), [0, 0, 1, 0, 0, 0].map((top) => new MeshPhysicalMaterial(top ? { map: tracks, roughness: 0.45, clearcoat: 0.4 } : { color: '#c9c3a4', roughness: 0.6 })))
  const chip = matter.chip()
  const steel = matter.steel()
  const gold = matter.gold()
  const all = group(plate)
  const put = (thing: Mesh, x: number, z: number, y = 0.035) => {
    thing.position.set(x * width, y, z * depth)
    all.add(thing)
    return thing
  }
  const side = Math.min(depth * 0.55, 0.62)
  put(new Mesh(box(side * 1.25, 0.12, side), steel), -0.18, 0, 0.09)
  put(new Mesh(box(side * 0.75, 0.09, side * 0.75, 0.015), chip), 0.14, 0.02, 0.08)
  put(new Mesh(box(side * 0.5, 0.07, side * 0.36, 0.01), chip), 0.32, -0.16, 0.07)
  for (let i = 0; i < 9; i++) put(new Mesh(box(0.09, 0.05, 0.05, 0.008), i % 3 ? new MeshStandardMaterial({ color: '#b39b78', roughness: 0.5 }) : chip), -0.02 + (i % 5) * 0.095, i < 5 ? 0.32 : -0.34, 0.055)
  for (const z of [-0.44, 0.44]) for (let i = 0; i < 10; i++) put(new Mesh(new CylinderGeometry(0.035, 0.035, 0.075, 12), gold), -0.44 + i * 0.098, z, 0.002)
  return solid(all)
}

/** A breadboard: 30 columns of holes, and its two pairs of rails. */
export const STEP = 0.2
export const column = (n: number) => (n - 14.5) * STEP
export function breadboard() {
  const [w, h, d] = [30 * STEP + 0.4, 0.42, 3.1]
  const face = paint(1536, 744, (c) => {
    c.fillStyle = '#e9e7e0'
    c.fillRect(0, 0, 1536, 744)
    const line = (z: number, colour: string) => {
      c.fillStyle = colour
      c.fillRect(40, (z / d + 0.5) * 744 - 2, 1456, 4)
    }
    for (const s of [-1, 1]) {
      line(s * 1.47, '#d8433b')
      line(s * 1.03, '#3b6bd8')
    }
    c.fillStyle = '#c9c6bc'
    c.fillRect(0, 372 - 14, 1536, 28)
    c.fillStyle = '#9a978e'
    c.font = '500 17px monospace'
    for (let i = 0; i < 30; i += 5) c.fillText(String(i + 1), ((column(i) / w + 0.5) * 1536) - 8, 372 + 236)
  })
  const white = new MeshStandardMaterial({ color: '#e9e7e0', roughness: 0.5 })
  const body = new Mesh(box(w, h, d, 0.06), white)
  const top = new Mesh(new BoxGeometry(w - 0.08, 0.01, d - 0.08), new MeshStandardMaterial({ map: face, roughness: 0.55 }))
  top.position.y = h / 2
  const rows = [-1.36, -1.16, -0.94, -0.76, -0.58, -0.4, -0.22, 0.22, 0.4, 0.58, 0.76, 0.94, 1.16, 1.36]
  const holes = new InstancedMesh(new BoxGeometry(0.075, 0.012, 0.075), new MeshStandardMaterial({ color: '#26262a', roughness: 0.9 }), rows.length * 30)
  const place = new Matrix4()
  rows.forEach((z, r) => {
    for (let i = 0; i < 30; i++) holes.setMatrixAt(r * 30 + i, place.makeTranslation(column(i), h / 2 + 0.004, z))
  })
  return solid(group(body, top, holes))
}

/** A small light on its two legs. */
export function diode() {
  const glass = new MeshPhysicalMaterial({ color: '#fff2a8', roughness: 0.15, transparent: true, opacity: 0.85, clearcoat: 1, emissive: '#ffe66b', emissiveIntensity: 0 })
  const steel = matter.steel()
  const bulb = new Mesh(new CapsuleGeometry(0.2, 0.22, 12, 28), glass)
  bulb.position.y = 0.68
  const ring = new Mesh(new CylinderGeometry(0.245, 0.245, 0.07, 28), glass)
  ring.position.y = 0.52
  const leg = (x: number) => {
    const wire = new Mesh(new CylinderGeometry(0.022, 0.022, 0.55, 8), steel)
    wire.position.set(x, 0.24, 0)
    return wire
  }
  const all = solid(group(bulb, ring, leg(-0.1), leg(0.1)))
  bulb.castShadow = ring.castShadow = false
  return { all, glass }
}

/** A wire between two points, which hangs or arches. `draw` gives it a new end. */
export class Wire {
  readonly all
  private readonly skin
  private readonly tube
  private readonly plugs
  private drawn = ''
  constructor(colour: string) {
    this.skin = new MeshPhysicalMaterial({ color: colour, roughness: 0.42, clearcoat: 0.3 })
    this.tube = new Mesh(new BufferGeometry(), this.skin)
    const steel = matter.steel()
    this.plugs = [0, 1].map(() => {
      const grip = new Mesh(new CylinderGeometry(0.075, 0.075, 0.42, 14), matter.chip())
      grip.position.y = 0.42
      const pin = new Mesh(new CylinderGeometry(0.025, 0.025, 0.26, 8), steel)
      pin.position.y = 0.1
      return group(grip, pin)
    })
    this.all = solid(group(this.tube, ...this.plugs))
  }
  /** `lean` tips the free end, as fingers do. */
  draw(from: Vector3, to: Vector3, arch: number, lean = 0) {
    const key = [from.x, from.y, from.z, to.x, to.y, to.z, arch, lean].map((n) => n.toFixed(3)).join()
    if (key === this.drawn) return this
    this.drawn = key
    const [a, b] = this.plugs as [(typeof this.plugs)[0], (typeof this.plugs)[0]]
    a.position.copy(from)
    b.position.copy(to)
    b.rotation.z = lean
    const up = (p: Vector3, h: number, tilt = 0) => new Vector3(p.x - Math.sin(tilt) * h, p.y + Math.cos(tilt) * h, p.z)
    const reach = 0.6 + arch * 1.5
    this.tube.geometry.dispose()
    this.tube.geometry = new TubeGeometry(new CubicBezierCurve3(up(from, 0.55), up(from, reach), up(to, reach, lean), up(to, 0.55, lean)), 48, 0.052, 10)
    return this
  }
}

/** The glow of a light, seen from afar. */
export const spark = () => new Mesh(new SphereGeometry(0.05, 12, 10), new MeshStandardMaterial({ color: '#000', emissive: '#bfeaff', emissiveIntensity: 9 }))
