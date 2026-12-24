import {
  AdditiveBlending, CatmullRomCurve3, CylinderGeometry, Euler, ExtrudeGeometry, Group, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Path, Plane, PlaneGeometry, PointLight, SphereGeometry, TubeGeometry, Vector3, type Material,
} from 'three'
import { board } from './three/board'
import { armShape, glasses, HOME, type Glasses } from './three/glasses'
import { group, inPicture, mark, matter, room3D, solid, Springs, SUN, Tip, type Set3D } from './three/kit'

const on = (beat: string) => (...beats: string[]) => beats.includes(beat)
const SIDES = [-1, 1] as const

function assemble(springs: Springs, pair: Glasses, apart = false) {
  const late = (n: number) => ({ pull: 4.5, wait: apart ? n * 0.07 : (5 - n) * 0.05 })
  springs.move('front', pair.front, [0, 0, apart ? 0.5 : 0], undefined, late(1))
  SIDES.forEach((side, i) => {
    const [ax, ay, az] = HOME.arm(side)
    const [sx, sy, sz] = HOME.screw(side)
    springs.move(`lens${i}`, pair.lenses[i]!, apart ? [side * 0.12, -0.1, 2.1] : [0, 0, 0], [apart ? -0.12 : 0, 0, 0], late(0))
    springs.move(`arm${i}`, pair.arms[i]!, apart ? [ax + side * 1.1, ay, az - 0.5] : [ax, ay, az], [0, apart ? side * 0.16 : 0, 0], late(2 + i))
    springs.move(`screw${i}`, pair.screws[i]!, apart ? [sx + side * 0.35, sy + 0.85, sz] : [sx, sy, sz], [0, apart ? 7 : 0, 0], late(3))
  })
}

/** The pair seen through, with an invented circuit in one arm. */
function seenThrough() {
  const plan = matter.plan()
  plan.opacity = 0.3
  const pair = glasses({ arms: [plan, plan] })
  pair.front.traverse((o) => o instanceof Mesh && (o.material = plan))
  pair.glass.opacity = 0.28
  SIDES.forEach((side, i) => {
    pair.arms[i]!.position.set(...HOME.arm(side))
    pair.screws[i]!.position.set(...HOME.screw(side))
  })
  const card = board(2.1, 0.32)
  // Flat against the arm, along it.
  card.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(0, 0, 1), new Vector3(1, 0, 0), new Vector3(0, 1, 0)))
  card.position.set(0.02, 0, -1.4)
  pair.arms[1]!.add(card)
  const cell = solid(new Mesh(new CylinderGeometry(0.2, 0.2, 0.1, 32), matter.steel()))
  cell.rotation.z = Math.PI / 2
  cell.position.set(-0.02, 0, -1.4)
  pair.arms[0]!.add(cell)
  // Along the brow, from one arm to the other.
  const wire = (colour: string, y: number) => {
    const line = Array.from({ length: 15 }, (_, i) => {
      const x = (i / 7 - 1) * 2.62
      return new Vector3(x, y + 0.1 * Math.cos(x * 2.4), -0.055 * x * x - 0.14)
    })
    const ends = SIDES.map((side) => new Vector3(side * 2.64, 0.56, -1))
    return new Mesh(new TubeGeometry(new CatmullRomCurve3([ends[0]!, ...line, ends[1]!]), 90, 0.022, 8), new MeshStandardMaterial({ color: colour, roughness: 0.4 }))
  }
  pair.all.add(wire('#e0382f', 0.74), wire('#2fbf62', 0.68))
  return pair
}

/** 14:00. The circuit in the 3D view, before it leaves for the phone. */
export function xray(): Set3D {
  const springs = new Springs()
  const { scene, camera } = room3D({ eye: [0, 4.8, 11.5], look: [0, 1.2, 0] })
  const pair = seenThrough()
  scene.add(pair.all)
  return {
    scene,
    camera,
    springs,
    pose: () => springs.move('pair', pair.all, [0, 1.5, 0], [0.1, -0.7, 0]),
    tick(_, idle) {
      pair.all.rotation.y = -0.7 + Math.sin(idle * 0.5) * 0.12
    },
  }
}

/** One half of the case: a side, and the edge around it. */
function shell(skin: Material, side: number) {
  const face = new ExtrudeGeometry(armShape(-0.14), { depth: 0.04, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 24 })
  const wall = armShape(-0.16)
  wall.holes.push(new Path(armShape(-0.08).getPoints(24)))
  const edge = new ExtrudeGeometry(wall, { depth: 0.24, bevelEnabled: false, curveSegments: 24 })
  const half = group(new Mesh(face, skin), new Mesh(edge, skin))
  half.children[0]!.position.z = side * 0.24 - (side > 0 ? 0 : 0.04)
  half.children[1]!.position.z = side > 0 ? 0 : -0.24
  return half
}

/** 16:30. A case drawn around the board, then printed. */
export function suit(): Set3D {
  const springs = new Springs()
  const { scene, camera } = room3D({ eye: [2.1, 4.8, 12.6], look: [1.5, 1.1, 0] })
  const card = board(2.5, 0.34)
  card.rotation.x = Math.PI / 2
  card.position.set(1.4, 0, 0)
  const plan = matter.plan()
  const fresh = matter.print()
  const level = new Plane(new Vector3(0, -1, 0), 0)
  fresh.clippingPlanes = [level]
  const halves = [shell(plan, -1), shell(plan, 1)]
  const printed = solid(group(shell(fresh, -1), shell(fresh, 1)))
  const all = new Group()
  all.add(card, ...halves, printed)
  // The arm is drawn from its hinge: this puts its middle in the middle.
  const stand = group(all)
  all.scale.setScalar(1.3)
  all.position.set(-2.75, 0.25, 0)
  const line = new Mesh(new PlaneGeometry(6.6, 0.05), new MeshBasicMaterial({ color: SUN, transparent: true, blending: AdditiveBlending, depthWrite: false }))
  const heat = new PointLight(SUN, 0, 0, 2)
  const knob = new Mesh(new SphereGeometry(0.1, 24, 18), new MeshBasicMaterial({ color: '#7fd8ff' }))
  const tip = new Tip(springs)
  scene.add(stand, line, heat, tip.all)
  halves[1]!.add(knob)
  let height = 0
  return {
    scene,
    camera,
    springs,
    marks: { tip: tip.all },
    pose(beat) {
      const is = on(beat)
      const small = is('short', 'grab')
      const shut = is('close', 'print')
      springs.move('stand', stand, [0, 1.6, 0], [0.12, is('print') ? -0.25 : 0.36, 0], { pull: 2.6 })
      springs.value('long', small ? 0.7 : 1, (v) => halves.forEach((h) => (h.scale.x = v)), { pull: 3.2 })
      springs.move('back', halves[0]!, [0, 0, shut ? 0 : -0.55], undefined, { pull: 3.6 })
      springs.move('cover', halves[1]!, [0, 0, shut ? 0 : 0.75], undefined, { pull: 3.6 })
      springs.value('knob', shut ? 0.01 : 1, (v) => knob.scale.set(v / halves[1]!.scale.x, v, v), { pull: 6 })
      springs.value('plan', 0.26, (v) => (plan.opacity = v))
      springs.value('print', is('print') ? 1 : 0, (v) => (height = v), { pull: is('print') ? 2.5 : 40 })
      tip.pose(is('close') ? inPicture(camera, 0.622, 0.925) : is('print') ? inPicture(camera, 0.703, 0.925) : inPicture(camera, 0.55, 0.74), { hold: is('grab', 'fit') })
    },
    tick(_, idle) {
      knob.position.set(3.9, -0.3, 0.32)
      stand.updateMatrixWorld(true)
      tip.follow(knob)
      const y = MathUtils.lerp(-0.1, 3.4, height)
      level.constant = y
      printed.visible = height > 0.01
      const working = Math.sin(Math.min(height * 1.02, 1) * Math.PI)
      line.position.set(0, y, 0.6)
      ;(line.material as MeshBasicMaterial).opacity = working
      heat.position.set(Math.sin(idle * 7) * 2, y, 1)
      heat.intensity = working * 14
    },
  }
}

/** 21:00. The finished pair, which says nothing. */
export function reveal(): Set3D {
  const springs = new Springs()
  const { scene, camera } = room3D({ eye: [0, 4, 12], look: [0, 1.45, 0] })
  const pair = glasses({ arms: [matter.print(), matter.print()] })
  const glow = new PointLight('#5fdcff', 0, 0, 2)
  scene.add(pair.all, glow)
  assemble(springs, pair)
  return {
    scene,
    camera,
    springs,
    marks: { a: mark(pair.all, -2.6, 0.7, 0), b: mark(pair.all, 0, 0.9, 0), c: mark(pair.all, 2.6, 0.5, 0) },
    pose(beat) {
      const is = on(beat)
      const angle = is('rest') ? 0 : is('left') ? 0.95 : is('right') ? -0.8 : -0.22
      springs.move('pair', pair.all, [0, 1.75, 0.6], [0.14, angle, 0], { pull: 2.8 })
      springs.value('glow', is('lit', 'tags') ? 1 : 0, (v) => ((pair.glass.emissiveIntensity = v * 2), (glow.intensity = v * 12)), { pull: 3.4, wait: 0.2 })
    },
    tick(_, idle) {
      pair.all.position.y += Math.sin(idle * 1.2) * 0.04
      glow.position.set(0, 1.9, 2.4).applyEuler(new Euler(0, pair.all.rotation.y, 0))
    },
  }
}
