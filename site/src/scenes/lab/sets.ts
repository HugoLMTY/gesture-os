import { AdditiveBlending, Euler, ExtrudeGeometry, Group, MathUtils, Mesh, MeshStandardMaterial, Path, Plane, PlaneGeometry, PointLight, MeshBasicMaterial, Shape, Vector3, type Material } from 'three'
import { board, breadboard, column, diode, spark, Wire } from './three/board'
import { armShape, glasses, HOME, type Glasses } from './three/glasses'
import { Hand3D } from './three/hand'
import { group, mark, matter, solid, Springs, SUN, table, type Set3D } from './three/kit'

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
    springs.move(`screw${i}`, pair.screws[i]!, apart ? [sx + side * 0.35, sy + 1.05, sz] : [sx, sy, sz], [0, apart ? 7 : 0, 0], late(3))
  })
}

/** 07:30. An ordinary pair, taken apart in the air. */
export function apart(): Set3D {
  const springs = new Springs()
  const { scene, camera } = table({ eye: [0, 4.2, 13], look: [0, 1.75, 0] })
  const pair = glasses()
  const [left, right] = [new Hand3D('left', springs, { left: true }), new Hand3D('right', springs)]
  scene.add(pair.all, left.all, right.all)
  const held = mark(pair.arms[1], 0, 0, -0.9)
  return {
    scene,
    camera,
    springs,
    marks: { front: mark(pair.front, 0, -1, 0), arm: mark(pair.arms[0], 0, 0.3, -1), screw: mark(pair.screws[1], 0, 0.3, 0) },
    pose(beat) {
      const is = on(beat)
      const open = !is('whole')
      const pick = is('pick', 'turn')
      assemble(springs, pair, open)
      springs.move('pair', pair.all, [pick ? -0.9 : 0, 2.2, 0], [0.16, is('show') ? -0.62 : -0.38, 0], { pull: 3 })
      if (pick) springs.move('arm1', pair.arms[1], [3.7, 1.35, 1.6], [is('turn') ? 0.5 : 0.1, is('turn') ? 2.1 : 1.35, is('turn') ? -0.25 : 0], { pull: 4 })
      left.pose(open ? [-4.1, 1.5, 1.8] : [-2.9, 1.4, 2.4], { turn: [-0.35, 0.35, open ? 0.1 : -0.15], pull: 3.6 })
      if (pick) left.pose([-8, -2, 2], { turn: [-0.35, 0.35, 0.2], pull: 3 })
      right.pose(pick ? [3.6, 3, 2.4] : open ? [4.1, 1.5, 1.8] : [2.9, 1.4, 2.4], { pinch: pick, hold: pick, turn: pick ? [-0.6, -0.3, is('turn') ? 0.75 : 0.45] : [-0.35, -0.35, open ? -0.1 : 0.15], pull: 3.6 })
    },
    tick(_, idle) {
      pair.all.position.y += Math.sin(idle * 1.3) * 0.05
      pair.all.rotation.z = Math.sin(idle * 0.9) * 0.012
      pair.all.updateMatrixWorld(true)
      right.follow(held)
    },
  }
}

/** 10:00. The wire that was missing. */
export function bench(): Set3D {
  const springs = new Springs()
  const { scene, camera } = table({ eye: [0, 6.6, 9.6], look: [0.2, 0.75, 0.1] })
  const top = 0.42
  const base = breadboard()
  base.position.y = 0.21
  const card = board(2.3, 1.2)
  card.position.set(-1.25, top + 0.2, 0)
  const lamp = diode()
  lamp.all.position.set(column(24), top, -0.4)
  const [red, sun, green] = [new Wire('#d8372f'), new Wire('#e8df3a'), new Wire('#2fae6b')]
  red.draw(new Vector3(column(12), top, -0.94), new Vector3(column(24) - 0.1, top, -0.76), 0.75)
  sun.draw(new Vector3(column(3), top, -1.36), new Vector3(column(19), top, -1.16), 0.9)
  const glow = new PointLight('#ffe27a', 0, 0, 2)
  glow.position.set(column(24), 1.3, -0.1)
  const zap = new PointLight('#a8e4ff', 0, 0, 2)
  const bits = Array.from({ length: 9 }, spark)
  const right = new Hand3D('right', springs)
  scene.add(base, card, lamp.all, red.all, sun.all, green.all, glow, zap, ...bits, right.all)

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
    marks: { wire: grip, lamp: mark(lamp.all, 0, 1.1, 0) },
    pose(beat) {
      const is = on(beat)
      const [plugged, lit] = [is('plug', 'light', 'admire'), is('light', 'admire')]
      springs.move('end', end, is('warn', 'grab') ? [3.75, 0.16, 1.55] : is('pull') ? [1.1, 1.25, 1.5] : [hole.x, plugged ? top : 1.2, hole.z], undefined, { pull: is('plug') ? 6 : 3.4 })
      springs.value('lean', is('warn', 'grab') ? -1.15 : is('pull') ? -0.35 : 0, (v) => (end.rotation.z = lean = v), { pull: 4 })
      if (is('plug')) since = -0.75
      if (is('warn')) since = 99
      springs.value('lamp', lit ? 1 : 0, (v) => ((lamp.glass.emissiveIntensity = v * 3.2), (glow.intensity = v * 26)), { pull: 7 })
      const hold = is('grab', 'pull', 'plug')
      right.pose(is('warn') ? [8, 1.2, 3] : is('grab') ? [3.9, 0.6, 1.9] : lit ? [8, 1, 3.4] : [0.6, 1, 1.4], { pinch: hold, hold, turn: hold ? [-0.95, -0.15, 0.5] : [-0.8, -0.1, -0.5], pull: 3.6 })
    },
    tick(dt, idle) {
      end.updateMatrixWorld(true)
      green.draw(start, end.position, 0.5, lean)
      right.follow(grip)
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

/** 14:00. A case that closes around the board, then gets printed. */
export function suit(): Set3D {
  const springs = new Springs()
  const { scene, camera } = table({ eye: [0, 3.9, 11.5], look: [0, 1.55, 0] })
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
  all.scale.setScalar(1.35)
  all.position.set(-2.85, 0.25, 0)
  const line = new Mesh(new PlaneGeometry(6.6, 0.05), new MeshBasicMaterial({ color: SUN, transparent: true, blending: AdditiveBlending, depthWrite: false }))
  const heat = new PointLight(SUN, 0, 0, 2)
  const right = new Hand3D('right', springs)
  scene.add(stand, line, heat, right.all)
  const grip = mark(halves[1]!, 3.2, 0.1, 0.32)
  let height = 0
  return {
    scene,
    camera,
    springs,
    marks: { gap: mark(all, 0.6, -0.5, 0.2), done: mark(all, 0.6, -0.5, 0.2) },
    pose(beat) {
      const is = on(beat)
      const gone = is('boards')
      const shut = is('close', 'print')
      springs.move('stand', stand, [0, 2, 0], [0.12, is('print') ? -0.28 : gone ? 0.35 : 0.42, 0], { pull: 2.6 })
      springs.move('back', halves[0]!, [0, 0, gone ? -3 : shut ? 0 : -0.85], undefined, { pull: 3.6 })
      springs.move('cover', halves[1]!, [0, 0, gone ? 4 : is('shell') ? 1.9 : is('lid') ? 1.2 : 0], undefined, { pull: 3.6 })
      springs.value('plan', gone ? 0 : 0.24, (v) => (plan.opacity = v), { pull: 4 })
      springs.value('print', is('print') ? 1 : 0, (v) => (height = v), { pull: is('print') ? 2.7 : 40 })
      const hold = is('lid', 'close')
      right.pose(hold ? [2.6, 2.2, 1.8] : is('print') ? [8, 1.4, 2] : [8, 1, 2.6], { pinch: hold, hold, turn: hold ? [-0.55, -0.3, 0.5] : [-0.4, -0.3, -0.4], pull: 3.6 })
    },
    tick(_, idle) {
      stand.position.y += Math.sin(idle * 1.2) * 0.04
      stand.updateMatrixWorld(true)
      right.follow(grip)
      const y = MathUtils.lerp(0.3, 3.9, height)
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

/** 18:00. The finished pair, which says nothing. */
export function reveal(): Set3D {
  const springs = new Springs()
  const { scene, camera } = table({ eye: [0, 3.7, 12.5], look: [0, 1.7, 0] })
  const pair = glasses({ arms: [matter.print(), matter.print()] })
  const right = new Hand3D('right', springs)
  const glow = new PointLight('#5fdcff', 0, 0, 2)
  scene.add(pair.all, right.all, glow)
  assemble(springs, pair)
  const held = mark(pair.all, 2.7, 0.35, -0.1)
  return {
    scene,
    camera,
    springs,
    marks: { a: mark(pair.all, -2.6, 0.7, 0), b: mark(pair.all, 0, 0.9, 0), c: mark(pair.all, 2.6, 0.5, 0) },
    pose(beat) {
      const is = on(beat)
      const hold = is('grab', 'turn')
      const angle = is('rest') ? 0.75 : is('grab') ? 0.7 : is('turn') ? -0.62 : is('lit') ? -0.3 : -0.12
      springs.move('pair', pair.all, [0, 2.15, 0.6], [0.14, angle, 0], { pull: 2.8 })
      springs.value('glow', is('lit', 'tags') ? 1 : 0, (v) => ((pair.glass.emissiveIntensity = v * 2), (glow.intensity = v * 12)), { pull: 3.4, wait: 0.25 })
      right.pose(hold ? [2.6, 2.5, 1] : [8, 1, 2.6], { pinch: hold, hold, turn: hold ? [-0.5, -0.3, 0.5] : [-0.4, -0.3, -0.4], pull: 3.6 })
    },
    tick(_, idle) {
      pair.all.position.y += Math.sin(idle * 1.2) * 0.05
      pair.all.rotation.x += Math.sin(idle * 0.8) * 0.015
      pair.all.updateMatrixWorld(true)
      glow.position.set(0, 2.3, 2.4).applyEuler(new Euler(0, pair.all.rotation.y, 0))
      right.follow(held)
    },
  }
}

/** 03:47. The two pictures of the files, and the hand that opens them. */
export function benchPicture(): Set3D {
  const set = bench()
  const { pose } = set
  return { ...set, marks: undefined, pose: () => pose('admire') }
}
export function pairPicture(): Set3D {
  const set = reveal()
  const { pose } = set
  return { ...set, marks: undefined, pose: () => pose('lit') }
}
export function thief(): Set3D {
  const springs = new Springs()
  const { scene, camera } = table({ floor: false, look: [0, 3.6, 0] })
  const right = new Hand3D('right', springs)
  scene.add(right.all)
  return {
    scene,
    camera,
    springs,
    pose(beat) {
      const is = on(beat)
      const at: [number, number, number] = is('sealed') ? [-2.4, 4.3, 2] : is('name') ? [3, 4.3, 2] : is('peek') ? [3.8, 2.4, 2] : [-3.6, 2.7, 2]
      const pinch = is('peek', 'slide')
      right.pose(is('second', 'stay', 'cut') ? [9, 0.5, 2] : at, { pinch, turn: [-0.45, -0.2, is('name') ? -0.3 : is('slide') ? 0.6 : 0.2], pull: 3.8 })
    },
  }
}
