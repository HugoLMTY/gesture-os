import { BufferGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, Group, Mesh, MeshPhysicalMaterial, Shape, Vector2, type Material } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { group, matter, paint, solid } from './kit'

const MIDDLE = 1.4
/** The outline of a lens: a rounded square, a little wider at the brow. */
const rim = (grow: number, side: number, steps = 88) =>
  Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2
    const soft = (v: number) => Math.sign(v) * Math.abs(v) ** 0.72
    const y = soft(Math.sin(a)) * (0.78 + grow)
    const x = soft(Math.cos(a)) * (1.04 + grow) * (1 + 0.09 * y)
    return new Vector2(side * (MIDDLE + x), y + 0.05 * x)
  })
/** The front follows the face. */
const bend = (x: number) => -0.055 * x * x

/** A closed or open line, given a rounded section: `wide` in the plane of the face, `deep` across it. */
function swept(line: Vector2[], closed: boolean, wide: (k: number) => number, deep: number) {
  const around = 20
  const n = line.length
  const at: number[] = []
  const faces: number[] = []
  line.forEach((p, i) => {
    const before = line[closed ? (i + n - 1) % n : Math.max(i - 1, 0)]!
    const after = line[closed ? (i + 1) % n : Math.min(i + 1, n - 1)]!
    const out = after.clone().sub(before).normalize()
    const size = wide(i / n)
    for (let s = 0; s < around; s++) {
      const a = (s / around) * Math.PI * 2
      const flat = (v: number) => Math.sign(v) * Math.abs(v) ** 0.6
      const [w, d] = [flat(Math.cos(a)) * size, flat(Math.sin(a)) * deep]
      const x = p.x + out.y * w
      at.push(x, p.y - out.x * w, d + bend(x))
    }
  })
  for (let i = 0; i < (closed ? n : n - 1); i++)
    for (let s = 0; s < around; s++) {
      const [a, b] = [i * around + s, i * around + ((s + 1) % around)]
      const [c, d] = [((i + 1) % n) * around + s, ((i + 1) % n) * around + ((s + 1) % around)]
      faces.push(a, c, b, b, c, d)
    }
  const shape = new BufferGeometry()
  shape.setAttribute('position', new Float32BufferAttribute(at, 3))
  shape.setIndex(faces)
  shape.computeVertexNormals()
  return shape
}

function front(skin: Material) {
  skin.side = DoubleSide
  // Thicker at the brow than under the cheek.
  const ring = (side: number) => new Mesh(swept(rim(0.08, side), true, (k) => 0.125 + 0.035 * Math.sin(k * Math.PI * 2), 0.13), skin)
  const arc = Array.from({ length: 24 }, (_, i) => {
    const x = (i / 23 - 0.5) * 0.9
    return new Vector2(x, 0.4 - x * x * 0.7)
  })
  const bridge = new Mesh(swept(arc, false, (k) => 0.13 + 0.12 * (2 * k - 1) ** 2, 0.12), skin)
  const corner = (side: number) => {
    const end = new Mesh(new RoundedBoxGeometry(0.42, 0.4, 0.3, 4, 0.09), skin)
    end.position.set(side * 2.62, 0.56, bend(2.6) - 0.03)
    end.rotation.y = side * 0.28
    return end
  }
  return group(ring(1), ring(-1), bridge, corner(1), corner(-1))
}

function lens(side: number, glass: Material) {
  const rings = 14
  const edge = rim(0.03, side)
  const n = edge.length
  const at: number[] = []
  const uv: number[] = []
  const faces: number[] = []
  for (let r = 0; r <= rings; r++)
    for (const p of edge) {
      const k = r / rings
      const x = side * MIDDLE + (p.x - side * MIDDLE) * k
      at.push(x, p.y * k, bend(x) + 0.1 * (1 - k * k))
      uv.push((x + 2.6) / 5.2, (p.y * k + 0.95) / 1.9)
    }
  for (let r = 0; r < rings; r++)
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [r * n + i, r * n + ((i + 1) % n), (r + 1) * n + i, (r + 1) * n + ((i + 1) % n)]
      faces.push(...(side > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c]))
    }
  const shape = new BufferGeometry()
  shape.setAttribute('position', new Float32BufferAttribute(at, 3))
  shape.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  shape.setIndex(faces)
  shape.computeVertexNormals()
  return new Mesh(shape, glass)
}

/** Seen from the side: straight from the hinge, then down behind the ear. */
export function armShape(shrink = 0) {
  const s = shrink
  const shape = new Shape()
  shape.moveTo(s, 0.24 - s)
  shape.lineTo(2.9, 0.17 - s)
  shape.bezierCurveTo(3.5, 0.14 - s, 3.9, -0.2 - s, 4.3 - s, -0.72)
  shape.quadraticCurveTo(4.3 - s, -0.98 + s, 4.02 + s, -0.92 + s)
  shape.bezierCurveTo(3.6, -0.5 + s, 3.4, -0.2 + s, 2.9, -0.15 + s)
  shape.lineTo(s, -0.24 + s)
  shape.closePath()
  return shape
}
/** An arm that starts at its hinge and goes back, away from the face. */
export function arm(skin: Material) {
  const shape = new ExtrudeGeometry(armShape(0.03), { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.04, bevelSegments: 3, curveSegments: 20 })
  shape.translate(0, 0, -0.05)
  shape.rotateY(Math.PI / 2)
  return group(new Mesh(shape, skin))
}

/** A light that comes from the edges and shows nothing. */
const light = () =>
  paint(512, 192, (c) => {
    c.fillStyle = '#03121c'
    c.fillRect(0, 0, 512, 192)
    for (const [x, y, r, colour] of [[60, 180, 150, '#2fb8ff'], [452, 180, 150, '#2fb8ff'], [250, 30, 120, '#0d6cb0'], [150, 60, 60, '#8fe9ff'], [400, 70, 50, '#8fe9ff']] as const) {
      const spot = c.createRadialGradient(x, y, 0, x, y, r)
      spot.addColorStop(0, colour)
      spot.addColorStop(1, 'transparent')
      c.globalAlpha = 0.75
      c.fillStyle = spot
      c.fillRect(0, 0, 512, 192)
    }
  })

export interface Glasses {
  all: Group
  front: Group
  /** Left, then right, as seen from the front. */
  lenses: [Group, Group]
  arms: [Group, Group]
  screws: [Group, Group]
  glass: MeshPhysicalMaterial
}
export function glasses(skins: { arms?: [Material, Material] } = {}): Glasses {
  const skin = matter.acetate()
  const glass = new MeshPhysicalMaterial({ color: '#1d3a52', roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.72, envMapIntensity: 3, emissive: '#6fdcff', emissiveMap: light(), emissiveIntensity: 0 })
  const steel = matter.steel()
  const screw = () => {
    const body = new Mesh(new CylinderGeometry(0.035, 0.035, 0.42, 14), steel)
    const head = new Mesh(new CylinderGeometry(0.075, 0.075, 0.06, 20), steel)
    head.position.y = 0.23
    return group(body, head)
  }
  const [left, right] = skins.arms ?? [skin, skin]
  const parts: Glasses = {
    all: new Group(),
    front: front(skin),
    lenses: [group(lens(-1, glass)), group(lens(1, glass))],
    arms: [arm(left), arm(right)],
    screws: [screw(), screw()],
    glass,
  }
  parts.all.add(parts.front, ...parts.lenses, ...parts.arms, ...parts.screws)
  solid(parts.all)
  return parts
}
/** Where the parts are when the pair is whole. */
export const HOME = {
  arm: (side: number): [number, number, number] => [side * 2.66, 0.56, bend(2.66) - 0.14],
  screw: (side: number): [number, number, number] => [side * 2.56, 0.6, bend(2.66) - 0.16],
}
