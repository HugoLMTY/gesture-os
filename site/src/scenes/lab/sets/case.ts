// 16:30, in the foundry: the case that is drawn around the board (on the screen), and the printer that makes it.
import {
  BoxGeometry, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DoubleSide, EdgesGeometry, ExtrudeGeometry, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Path, Plane, PointLight, RingGeometry, SphereGeometry, Vector3, type Material,
} from 'three'
import { board } from '../three/board'
import { armShape } from '../three/glasses'
import { group, mark, matter, room3D, solid, Springs, SUN, type Set3D } from '../three/kit'

/** Millimetres in one unit of the set: the full case (148 mm) is 4.34 units long. */
const MM = 34.1
export const SHORT = 104
export const LONG = 148
/** How much each beat lacks to the full length, in mm. */
const LACKS: Record<string, number> = { short: 44, hover: 44, grab: 44, pull: 27, more: 11, reset: 44 }
/** The end of the board when it is all in, from the hinge. */
const BOARD = 2.86

/** A shell whose hook can slide along: what is past the straight part moves, the rest stays. */
class Stretch {
  private readonly parts: { geometry: BufferGeometry; base: Float32Array }[] = []
  private now = 0
  add<T extends BufferGeometry>(geometry: T) {
    this.parts.push({ geometry, base: Float32Array.from(geometry.getAttribute('position').array) })
    return geometry
  }
  by(dx: number) {
    if (Math.abs(dx - this.now) < 0.0005) return
    this.now = dx
    for (const { geometry, base } of this.parts) {
      const at = geometry.getAttribute('position')
      for (let i = 0; i < at.count; i++) if (base[i * 3]! > 2.5) at.setX(i, base[i * 3]! + dx)
      at.needsUpdate = true
      geometry.computeBoundingSphere()
    }
  }
}

/** One half of the case: a side, and the edge around it, from 0 upwards. `side` -1 is the back, 1 the lid. */
function half(skin: Material, side: number, stretch: Stretch, deep = 0.24, ink?: Material) {
  const face = new ExtrudeGeometry(armShape(-0.14), { depth: 0.04, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 20 })
  const wall = armShape(-0.16)
  wall.holes.push(new Path(armShape(-0.07).getPoints(20)))
  const edge = new ExtrudeGeometry(wall, { depth: deep, bevelEnabled: false, curveSegments: 20 })
  const [a, b] = [new Mesh(stretch.add(face), skin), new Mesh(stretch.add(edge), skin)]
  a.position.z = side > 0 ? deep : -deep - 0.04
  b.position.z = side > 0 ? 0 : -deep
  const all = group(a, b)
  if (ink) {
    const lines = new LineSegments(new EdgesGeometry(edge, 30), ink)
    stretch.add(lines.geometry)
    lines.position.z = b.position.z
    all.add(lines)
  }
  return all
}

// ---- on the screen

export function caseModel(report: (mm: number) => void): Set3D {
  const springs = new Springs()
  const { scene, camera } = room3D({ eye: [1.34, 3.88, 9.24], look: [0.04, 1.15, 0] })
  const stretch = new Stretch()
  const plan = matter.plan()
  plan.opacity = 0.24
  plan.side = DoubleSide
  const ink = new LineBasicMaterial({ color: '#9fe6ff', transparent: true, opacity: 0.8 })
  const back = half(plan, -1, stretch, 0.24, ink)
  const lid = half(plan, 1, stretch, 0.18, ink)
  const card = board(2.74, 0.34)
  card.rotation.x = Math.PI / 2
  card.position.set(BOARD - 1.37, 0, -0.04)

  // What sticks out: red, over the board.
  const red = new MeshBasicMaterial({ color: '#ff3b30', transparent: true, opacity: 0.6, depthWrite: false })
  const redInk = new LineBasicMaterial({ color: '#ff8a80', transparent: true })
  const box = new BoxGeometry(1, 0.46, 0.2)
  const clash = group(new Mesh(box, red), new LineSegments(new EdgesGeometry(box), redInk))
  clash.position.z = -0.03

  // The handle at the end of the hook: the thing the mouse takes.
  const grab = new MeshBasicMaterial({ color: SUN, toneMapped: false })
  const knob = group(
    new Mesh(new SphereGeometry(0.15, 24, 18), grab),
    new Mesh(new RingGeometry(0.24, 0.29, 40), new MeshBasicMaterial({ color: SUN, toneMapped: false, transparent: true, opacity: 0.9 })),
  )
  const halo = new Mesh(new CircleGeometry(0.5, 40), new MeshBasicMaterial({ color: SUN, toneMapped: false, transparent: true, opacity: 0, depthWrite: false }))
  knob.add(halo)

  const all = group(back, lid, card, clash, knob)
  all.position.x = -2.1
  const stand = group(all)
  stand.position.set(0, 1.55, 0)
  stand.rotation.set(0.1, 0.26, 0)
  const lamp = new PointLight('#ff4a3a', 0, 0, 2)
  scene.add(stand, lamp)

  const marks = {
    knob: mark(all, 4.3, -0.86, 0),
    a: mark(all, -0.16, 0, 0),
    b: mark(all, 4.46, -0.9, 0),
    la: mark(all, -0.16, -1.42, 0),
    lb: mark(all, 4.46, -1.42, 0),
    board: mark(all, BOARD, 0, 0),
  }
  const cyan = new Color('#7fd8ff')
  const green = new Color('#6fdc8c')
  let dx = -44 / MM
  let over = 1
  let lit = 0
  return {
    scene,
    camera,
    springs,
    marks,
    pose(beat) {
      const is = (...beats: string[]) => beats.includes(beat)
      const open = is('short', 'hover', 'grab', 'pull', 'more', 'fit', 'reset')
      springs.value('dx', -(LACKS[beat] ?? 0) / MM, (v) => (dx = v), { pull: is('reset') ? 6 : 5.5 })
      springs.move('lid', lid, open ? [0, 0.78, 0.35] : [0, 0, 0], undefined, { pull: 5.5 })
      springs.value('good', is('fit', 'close') ? 1 : 0, (v) => plan.color.lerpColors(cyan, green, v), { pull: 7, wait: is('fit') ? 0.45 : 0 })
      springs.value('hot', is('hover', 'grab', 'pull', 'more') ? 1 : 0, (v) => (lit = v), { pull: 8, wait: is('hover') ? 0.55 : 0 })
      springs.value('knob', is('short', 'hover', 'grab', 'pull', 'more', 'fit', 'reset') ? 1 : 0.001, (v) => knob.scale.setScalar(v), { pull: 6 })
    },
    tick(_, idle) {
      stretch.by(dx)
      over = Math.max(0, -dx) / (44 / MM)
      clash.visible = over > 0.02
      clash.scale.x = Math.max(-dx, 0.001)
      clash.position.x = BOARD + dx / 2
      const throb = 0.5 + 0.5 * Math.sin(idle * 6)
      red.opacity = Math.min(1, over * 4) * (0.45 + 0.3 * throb)
      redInk.opacity = Math.min(1, over * 4)
      lamp.position.set(-2.1 + BOARD + dx / 2, 1.9, 1.2)
      lamp.intensity = over * (6 + 5 * throb)
      knob.position.set(4.3 + dx, -0.86, 0.02)
      grab.color.copy(SUN).lerp(new Color('#ffffff'), lit * 0.5)
      ;(halo.material as MeshBasicMaterial).opacity = lit * 0.22
      halo.scale.setScalar(1 + lit * 0.2 * throb)
      marks.knob.position.x = 4.3 + dx
      marks.b.position.x = 4.46 + dx
      marks.lb.position.x = 4.46 + dx
      stand.rotation.y = 0.26 + Math.sin(idle * 0.6) * 0.012
      // The last millimetre of the spring is nothing to read: it is in.
      report(dx * MM > -1.2 ? LONG : Math.round(LONG + dx * MM))
    },
  }
}

// ---- the printer

const BED = 0.14
const TALL = 0.62

export function printer(report: (done: number) => void): Set3D {
  const springs = new Springs()
  const { scene, camera } = room3D({ eye: [3.4, 9.2, 14.2], look: [0, 1.05, -0.1], grid: false })
  const black = new MeshStandardMaterial({ color: '#7789a8', roughness: 0.4, metalness: 0.3 })
  const steel = matter.steel()
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, skin: Material = black) => {
    const mesh = new Mesh(new BoxGeometry(w, h, d), skin)
    mesh.position.set(x, y, z)
    return mesh
  }
  const frame = solid(
    group(
      box(5.7, 0.5, 3.7, 0, -0.2, 0),
      box(5, 0.1, 3.1, 0, BED - 0.05, 0, new MeshStandardMaterial({ color: '#2f3a4d', roughness: 0.75 })),
      box(0.22, 3.4, 0.3, -2.72, 1.6, -1.6),
      box(0.22, 3.4, 0.3, 2.72, 1.6, -1.6),
      box(5.66, 0.24, 0.3, 0, 3.3, -1.6),
      // A closed frame, four posts and a square on top: nobody takes it for a laptop.
      box(0.22, 3.4, 0.22, -2.72, 1.6, 1.7),
      box(0.22, 3.4, 0.22, 2.72, 1.6, 1.7),
      box(5.66, 0.22, 0.22, 0, 3.3, 1.7),
      box(0.22, 0.22, 3.3, -2.72, 3.3, 0.05),
      box(0.22, 0.22, 3.3, 2.72, 3.3, 0.05),
    ),
  )
  const rail = box(5.5, 0.14, 0.14, 0, 0, 0, steel)
  const carriage = group(
    box(0.66, 0.56, 0.5, 0, 0.55, 0, new MeshStandardMaterial({ color: '#3d4a5e', roughness: 0.4 })),
    box(0.4, 0.1, 0.06, 0, 0.62, 0.27, new MeshBasicMaterial({ color: SUN, toneMapped: false })),
  )
  const nozzle = new Mesh(new CylinderGeometry(0.11, 0.02, 0.24, 16), matter.gold())
  nozzle.position.y = 0.15
  carriage.add(nozzle)
  carriage.scale.setScalar(1.3)
  // The filament, from the back of the frame down to the head.
  const thread = new Mesh(new CylinderGeometry(0.035, 0.035, 1, 8), new MeshBasicMaterial({ color: SUN, toneMapped: false }))
  const inlet = new Vector3(-1.2, 3.4, -1.6)
  const feed = new Vector3()
  const up = new Vector3(0, 1, 0)
  const way = new Vector3()

  // The two halves lie side by side on the bed, and grow from it.
  const level = new Plane(new Vector3(0, -1, 0), 0)
  const yellow = matter.print()
  yellow.side = DoubleSide
  yellow.clippingPlanes = [level]
  yellow.emissive = SUN.clone()
  yellow.emissiveIntensity = 0.04
  yellow.color.set('#e3e63a')
  const stretch = new Stretch()
  const seam = new LineBasicMaterial({ color: '#77790f', clippingPlanes: [level] })
  const flat = (side: number, z: number) => {
    const piece = half(yellow, side, stretch, side > 0 ? 0.36 : 0.5, seam)
    const lie = new Group()
    lie.add(piece)
    piece.rotation.x = -Math.PI / 2
    piece.position.y = side > 0 ? 0 : 0.54
    // The lid prints face down, the back too.
    if (side > 0) piece.position.y = TALL, (piece.rotation.x = Math.PI / 2), (lie.position.z = 0.85)
    lie.position.set(-2.15, BED, z)
    return lie
  }
  const parts = solid(group(flat(-1, -0.45), flat(1, 0.35)))
  const hot = new PointLight('#ff9a3a', 0, 0, 2)
  const bead = new Mesh(new SphereGeometry(0.07, 12, 10), new MeshBasicMaterial({ color: '#fff7a0', toneMapped: false }))
  scene.add(frame, rail, carriage, thread, parts, hot, bead)

  let done = 0
  let busy = 0
  return {
    scene,
    camera,
    springs,
    pose(beat) {
      const is = (...beats: string[]) => beats.includes(beat)
      const to = is('print') ? 0.16 : is('layers') ? 0.62 : is('done', 'reset') ? 1.04 : 0
      springs.value('done', to, (v) => (done = v), { pull: is('print') ? 4 : is('layers') ? 3.2 : is('done') ? 8 : 40, wait: is('print') ? 0.55 : 0 })
      springs.value('busy', is('print', 'layers') ? 1 : 0, (v) => (busy = v), { pull: 5, wait: is('print') ? 0.35 : 0 })
      // Taken off the bed by someone who is in a hurry.
      springs.move('parts', parts, is('reset') ? [5.4, 2.6, 1] : [0, 0, 0], [0, 0, is('reset') ? -0.5 : 0], { pull: is('reset') ? 3 : 40 })
    },
    tick(_, idle) {
      const y = BED + Math.max(done, 0) * TALL
      level.constant = y + 0.005
      parts.visible = done > 0.01
      // Parked in its corner, or going to and fro over the piece.
      const x = Math.sin(idle * 7.3) * 2
      const z = Math.sin(idle * 2.9) * 0.6
      carriage.position.set(2 + (x - 2) * busy, 2 + (y - 2) * busy, -1 + (z + 1) * busy)
      rail.position.set(0, carriage.position.y + 0.8, carriage.position.z - 0.43)
      feed.copy(carriage.position).y += 1.05
      way.subVectors(inlet, feed)
      thread.scale.y = way.length()
      thread.position.copy(feed).addScaledVector(way, 0.5)
      thread.quaternion.setFromUnitVectors(up, way.normalize())
      hot.position.set(carriage.position.x, carriage.position.y + 0.15, carriage.position.z + 0.2)
      hot.intensity = busy * 5
      bead.visible = busy > 0.5
      bead.position.set(carriage.position.x, y + 0.02, carriage.position.z)
      report(Math.round(Math.min(Math.max(done, 0), 1) * 100))
    },
  }
}
