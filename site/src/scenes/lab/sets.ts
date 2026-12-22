import {
  AdditiveBlending, BoxGeometry, CatmullRomCurve3, CylinderGeometry, Euler, ExtrudeGeometry, Group, LatheGeometry, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Path, Plane, PlaneGeometry, PointLight, RingGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3, type Material,
} from 'three'
import { board, breadboard, column, diode, spark, Wire } from './three/board'
import { armShape, glasses, HOME, type Glasses } from './three/glasses'
import { group, inPicture, mark, matter, paint, room3D, solid, Springs, SUN, Tip, type Set3D } from './three/kit'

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

/** 07:30. An ordinary pair, taken apart in the 3D view. */
export function apart(): Set3D {
  const springs = new Springs()
  const { scene, camera } = room3D({ eye: [0, 4.6, 13], look: [0, 1.35, 0] })
  const pair = glasses()
  scene.add(pair.all)
  return {
    scene,
    camera,
    springs,
    marks: { front: mark(pair.front, 0, -1, 0), arm: mark(pair.arms[0], 0, 0.3, -1) },
    pose(beat) {
      const is = on(beat)
      assemble(springs, pair, !is('whole', 'grab'))
      springs.move('pair', pair.all, [0, 1.75, 0], [0.12, is('turn', 'look') ? 0.72 : -0.5, 0], { pull: is('turn') ? 3.2 : 3 })
    },
    tick(_, idle) {
      pair.all.position.y += Math.sin(idle * 1.3) * 0.03
    },
  }
}

/** The box that Teardown draws around a part that has something to say. */
function warning(w: number, h: number, d: number) {
  const ink = new MeshBasicMaterial({ color: '#f08a24', transparent: true })
  const all = new Group()
  for (const a of SIDES)
    for (const b of SIDES) {
      const edges: [number[], number[]][] = [[[w, 0, 0], [0, a * h, b * d]], [[0, h, 0], [a * w, 0, b * d]], [[0, 0, d], [a * w, b * h, 0]]]
      for (const [size, at] of edges) {
        const edge = new Mesh(new BoxGeometry(...(size.map((n) => n + 0.03) as [number, number, number])), ink)
        edge.position.set(at[0]! / 2, at[1]! / 2, at[2]! / 2)
        all.add(edge)
      }
    }
  return { all, ink }
}

/** 10:00. The wire that was missing. */
export function bench(): Set3D {
  const springs = new Springs()
  const { scene, camera } = room3D({ eye: [3.6, 7.8, 11], look: [1.75, 0.2, 0.35] })
  const top = 0.42
  const base = breadboard()
  base.position.y = 0.21
  const card = board(2.3, 1.2)
  card.position.set(-1.25, top + 0.2, 0)
  const lamp = diode()
  lamp.all.position.set(column(24), top, -0.4)
  const alarm = warning(0.75, 1.15, 0.7)
  alarm.all.position.set(column(24), top + 0.55, -0.4)
  const [red, sun, green] = [new Wire('#e0382f'), new Wire('#f0a028'), new Wire('#2fbf62')]
  red.draw(new Vector3(column(12), top, -0.94), new Vector3(column(24) - 0.1, top, -0.76), 0.6)
  sun.draw(new Vector3(column(3), top, -1.36), new Vector3(column(19), top, -1.16), 0.7)
  const glow = new PointLight('#ffe27a', 0, 0, 2)
  glow.position.set(column(24), 1.3, -0.1)
  const zap = new PointLight('#a8e4ff', 0, 0, 2)
  const bits = Array.from({ length: 9 }, spark)
  const tip = new Tip(springs)
  scene.add(base, card, lamp.all, alarm.all, red.all, sun.all, green.all, glow, zap, ...bits, tip.all)

  const start = new Vector3(column(24) + 0.1, top, -0.22)
  const hole = new Vector3(column(13), top, 0.94)
  zap.position.copy(hole).setY(top + 0.25)
  const end = mark(scene, 0, 0, 0)
  const grip = mark(end, 0, 0.45, 0)
  let since = 99
  let lean = 0
  return {
    scene,
    camera,
    springs,
    marks: { tip: tip.all },
    pose(beat) {
      const is = on(beat)
      const [plugged, lit] = [is('plug', 'light', 'admire'), is('light', 'admire')]
      springs.move('end', end, is('warn', 'grab') ? [2.4, 0.16, 2.6] : is('pull') ? [1.1, 1.25, 1.7] : [hole.x, plugged ? top : 1.2, hole.z], undefined, { pull: is('plug') ? 6 : 3.4 })
      springs.value('lean', is('warn', 'grab') ? -1.15 : is('pull') ? -0.35 : 0, (v) => (end.rotation.z = lean = v), { pull: 4 })
      if (is('plug')) since = -0.75
      if (is('warn')) since = 99
      springs.value('lamp', lit ? 1 : 0, (v) => ((lamp.glass.emissiveIntensity = v * 3.2), (glow.intensity = v * 26)), { pull: 7 })
      springs.value('alarm', plugged ? 0 : 1, (v) => (alarm.ink.opacity = v), { pull: 8, wait: plugged ? 0.8 : 0 })
      tip.pose(is('warn') ? inPicture(camera, 0.6, 0.84) : inPicture(camera, 0.84, 0.86), { hold: is('grab', 'pull', 'plug') })
    },
    tick(dt, idle) {
      end.updateMatrixWorld(true)
      green.draw(start, end.position, 0.6, lean)
      tip.follow(grip)
      since += dt
      // Two sparks, no more.
      const flash = [0, 0.32].map((t) => since - t).find((t) => t >= 0 && t < 0.28)
      zap.intensity = flash === undefined ? 0 : 60 * (1 - flash / 0.28) ** 2
      bits.forEach((bit, i) => {
        bit.visible = flash !== undefined
        const a = i * 2.4
        const far = (flash ?? 0) * (2.4 + (i % 3))
        bit.position.set(zap.position.x + Math.cos(a) * far, zap.position.y + far * (1.1 - (flash ?? 0) * 3) * (0.4 + (i % 4) / 4), zap.position.z + Math.sin(a) * far)
        bit.scale.setScalar(1 - (flash ?? 0) * 3)
      })
      glow.intensity *= 1 + Math.sin(idle * 9) * 0.015
    },
  }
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

/** The camera of the phone: a real table, and the circuit that stands on it. */
export function reality(): Set3D {
  const springs = new Springs()
  const { scene, camera } = room3D({ grid: false })
  const wood = paint(1024, 1024, (c) => {
    c.fillStyle = '#b98a5c'
    c.fillRect(0, 0, 1024, 1024)
    for (let i = 0; i < 260; i++) {
      c.fillStyle = `rgb(${i % 3 ? '95 60 32' : '225 180 130'} / ${0.05 + (i % 5) * 0.02})`
      c.fillRect(0, (i * 397) % 1024, 1024, 1 + (i % 4))
    }
    c.fillStyle = 'rgb(60 36 18 / 0.5)'
    for (const y of [256, 512, 768]) c.fillRect(0, y, 1024, 3)
  })
  const table = new Mesh(new PlaneGeometry(26, 16), new MeshStandardMaterial({ map: wood, roughness: 0.55 }))
  table.rotation.x = -Math.PI / 2
  table.position.y = -0.02
  const wall = new Mesh(new PlaneGeometry(60, 30), new MeshStandardMaterial({ color: '#d8cbb8', roughness: 1 }))
  wall.position.set(0, 8, -13)
  const cup = new Mesh(new LatheGeometry([[0, 0], [0.85, 0], [0.95, 0.1], [1, 1.9], [0.9, 1.9], [0.84, 0.25], [0, 0.2]].map(([x, y]) => new Vector2(x, y)), 48), new MeshStandardMaterial({ color: '#ef6a4c', roughness: 0.35 }))
  const handle = new Mesh(new TorusGeometry(0.5, 0.12, 14, 30), cup.material)
  handle.position.set(1.1, 1, 0)
  const coffee = new Mesh(new CylinderGeometry(0.88, 0.88, 0.02, 40), new MeshStandardMaterial({ color: '#2c1509', roughness: 0.15 }))
  coffee.position.y = 1.6
  const mug = solid(group(cup, handle, coffee))
  mug.position.set(-1.7, 0, -3.6)
  const pages = solid(new Mesh(new BoxGeometry(3.4, 0.22, 4.4), new MeshStandardMaterial({ color: '#f3efe6', roughness: 0.8 })))
  pages.position.set(2.2, 0.1, -3.4)
  pages.rotation.y = -0.35
  const pair = seenThrough()
  const ring = new Mesh(new RingGeometry(1.62, 1.67, 64), new MeshBasicMaterial({ color: SUN, transparent: true }))
  ring.rotation.x = -Math.PI / 2
  ring.position.set(0, 0.02, 0)
  scene.add(table, wall, mug, pages, pair.all, ring)
  const eye = new Vector3()
  return {
    scene,
    camera,
    springs,
    pose(beat) {
      const is = on(beat)
      const here = is('arrive', 'place', 'walk', 'near')
      springs.value('grow', here ? 0.55 : 0.01, (v) => pair.all.scale.setScalar(v), { pull: 5, wait: 0.15 })
      springs.move('pair', pair.all, is('arrive') ? [0.3, 1.3, 0.5] : [-0.2, 0.57, 0.56], [0, is('arrive') ? 0.6 : -0.35, 0], { pull: 4 })
      springs.value('ring', here && !is('near') ? 1 : 0, (v) => ((ring.material as MeshBasicMaterial).opacity = v), { pull: 5 })
      // The phone walks around: the pair stays on its table.
      springs.value('angle', is('walk') ? 0.75 : is('near') ? 0.95 : 0, (v) => (eye.x = v), { pull: 2.4 })
      springs.value('far', is('near') ? 9.4 : 12, (v) => (eye.z = v), { pull: 2.4 })
      springs.value('high', is('near') ? 3.4 : 5.4, (v) => (eye.y = v), { pull: 2.4 })
    },
    tick(_, idle) {
      // A phone is never quite still in a hand.
      const a = eye.x + Math.sin(idle * 0.9) * 0.015
      camera.position.set(Math.sin(a) * eye.z, eye.y + Math.sin(idle * 1.3) * 0.05, Math.cos(a) * eye.z)
      camera.lookAt(0, 0.65, 0)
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

// ---- 03:47. The pictures of the files.
const picture = (build: () => Set3D, beat: string) => (): Set3D => {
  const set = build()
  return { ...set, marks: undefined, pose: () => set.pose(beat) }
}
export const benchPicture = picture(bench, 'admire')
export const casePicture = picture(suit, 'fit')
export const pairPicture = picture(reveal, 'lit')
