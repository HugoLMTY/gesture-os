// 10:00, the workbench: a breadboard, its card and its lamp, and the wire that was missing.
import {
  AdditiveBlending, BoxGeometry, CircleGeometry, Group, Mesh, MeshBasicMaterial, PointLight, RingGeometry, Sprite, SpriteMaterial, Vector3,
} from 'three'
import { board, breadboard, column, diode, spark, Wire } from '../three/board'
import { inPicture, mark, paint, room3D, Springs, Tip, type Set3D } from '../three/kit'

/** The place of the tablet in the scene, which is also the picture of the set. */
export const BOX: [number, number, number, number] = [148, 20, 568, 440]

/** Where the camera stands, how far it steps to admire, and where the finger waits. */
interface View {
  eye: number[]
  look: number[]
  admire: { to: number[]; step: number; turn: number }
  shape: number
  rest: [number, number]
  after: [number, number]
}
/** The window of Teardown in the scene: the plate fills it. */
const STAGE: View = {
  eye: [1.55, 7.25, 8.35], look: [-0.05, 0.1, -0.3], admire: { to: [0.7, 0.6, 0], step: 0.04, turn: 0.2 },
  shape: BOX[2] / BOX[3], rest: [0.74, 0.8], after: [0.66, 0.74],
}
/** The small plate in the file of 03:47 (leak.ts). */
const FILE: View = {
  eye: [2.9, 8, 9.6], look: [1.15, 0.1, 0.2], admire: { to: [1.9, 0.9, -0.2], step: 0.17, turn: 0.5 },
  shape: 566 / 408, rest: [0.84, 0.86], after: [0.7, 0.77],
}

/** The holes that would do: deep enough to read on the white board. */
const HOLE = '#0a9fe8'
/** The row of the ground rail, in front. */
const RAIL = 1.16

/** The box that Teardown draws around a part that has something to say. */
function warning(w: number, h: number, d: number) {
  const ink = new MeshBasicMaterial({ color: '#ff9a2e', transparent: true })
  const all = new Group()
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      const edges: [number[], number[]][] = [[[w, 0, 0], [0, a * h, b * d]], [[0, h, 0], [a * w, 0, b * d]], [[0, 0, d], [a * w, b * h, 0]]]
      for (const [size, at] of edges) {
        const edge = new Mesh(new BoxGeometry(...(size.map((n) => n + 0.08) as [number, number, number])), ink)
        edge.position.set(at[0]! / 2, at[1]! / 2, at[2]! / 2)
        all.add(edge)
      }
    }
  return { all, ink }
}

/** A soft round light, always facing the camera. */
function halo(colour: string) {
  const map = paint(128, 128, (c) => {
    const fade = c.createRadialGradient(64, 64, 4, 64, 64, 64)
    fade.addColorStop(0, colour)
    fade.addColorStop(0.35, `${colour}66`)
    fade.addColorStop(1, `${colour}00`)
    c.fillStyle = fade
    c.fillRect(0, 0, 128, 128)
  })
  return new Sprite(new SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending }))
}

export const bench = (): Set3D => build(FILE)
export const benchStage = (): Set3D => build(STAGE)

function build(view: View): Set3D {
  const springs = new Springs()
  const { scene, camera } = room3D(view)
  const top = 0.42
  const base = breadboard()
  base.position.y = 0.21
  const card = board(2.3, 1.2)
  card.position.set(-1.65, top + 0.2, -0.05)
  const lamp = diode()
  lamp.all.position.set(column(24), top, -0.4)
  lamp.all.scale.setScalar(1.15)
  const alarm = warning(0.85, 1.35, 0.8)
  alarm.all.position.set(column(24), top + 0.66, -0.4)
  const [red, sun, ground, green] = [new Wire('#e0382f'), new Wire('#f0a028'), new Wire('#3a4658'), new Wire('#2fbf62')]
  red.draw(new Vector3(column(12), top, -0.94), new Vector3(column(24) - 0.1, top, -0.76), 0.55)
  sun.draw(new Vector3(column(2), top, -1.36), new Vector3(column(17), top, -1.16), 0.6)
  ground.draw(new Vector3(column(3), top, 0.58), new Vector3(column(5), top, RAIL), 0.25)

  // The light of the card, which says that it is powered.
  const pulse = new Mesh(new BoxGeometry(0.09, 0.05, 0.09), new MeshBasicMaterial({ color: '#63ff9c' }))
  pulse.position.set(-0.62, top + 0.31, 0.3)

  const start = new Vector3(column(24) + 0.1, top, -0.22)
  const hole = new Vector3(column(11), top, RAIL)
  const loose = new Vector3(column(23), 0.1, 2.5)

  // The holes that would do: the whole ground rail, and the one the wire is drawn to.
  const ink = () => new MeshBasicMaterial({ color: HOLE, toneMapped: false, transparent: true, opacity: 0, depthWrite: false })
  const dotShape = new CircleGeometry(0.084, 16)
  const dots = Array.from({ length: 30 }, (_, i) => {
    const dot = new Mesh(dotShape, ink())
    dot.rotation.x = -Math.PI / 2
    dot.position.set(column(i), top + 0.03, RAIL)
    return dot
  })
  const strip = new Mesh(new BoxGeometry(30 * 0.2, 0.006, 0.19), ink())
  strip.position.set(0, top + 0.018, RAIL)
  const ringOf = (inner: number, outer: number) => {
    const ring = new Mesh(new RingGeometry(inner, outer, 40), ink())
    ring.rotation.x = -Math.PI / 2
    ring.position.copy(hole).setY(top + 0.045)
    return ring
  }
  const [aim, shock] = [ringOf(0.18, 0.31), ringOf(0.3, 0.38)]

  // The way of the finger.
  const trail = Array.from({ length: 11 }, (_, i) => {
    const dot = new Mesh(new CircleGeometry(0.035 + i * 0.008, 12), new MeshBasicMaterial({ color: HOLE, toneMapped: false, transparent: true, depthTest: false }))
    dot.renderOrder = 3
    return dot
  })

  const glow = new PointLight('#ffe27a', 0, 0, 2)
  glow.position.set(column(24), 1.5, 0.1)
  const shine = halo('#ffe98a')
  shine.position.set(column(24), top + 0.82, -0.4)
  const zap = new PointLight('#a8e4ff', 0, 0, 2)
  zap.position.copy(hole).setY(top + 0.3)
  const flare = halo('#c8efff')
  flare.position.copy(zap.position)
  const bits = Array.from({ length: 14 }, spark)
  const tip = new Tip(springs)
  scene.add(base, card, pulse, lamp.all, alarm.all, red.all, sun.all, ground.all, green.all, strip, ...dots, aim, shock, ...trail, glow, shine, zap, flare, ...bits, tip.all)

  const end = mark(scene, 0, 0, 0)
  const grip = mark(end, 0, 0.45, 0)
  const holeMark = mark(scene, hole.x, top, hole.z)
  const from = loose.clone().setY(loose.y + 0.45)
  const drawn = new Vector3()
  const on = { alarm: 1, holes: 0, lamp: 0, trail: 0, near: 0 }
  const [eye, look] = [camera.position.clone(), new Vector3().fromArray(view.look)]
  const [closer, at] = [new Vector3().fromArray(view.admire.to), new Vector3()]
  let since = 99
  let drop = 99
  let trembling = false
  let time = 0
  return {
    scene,
    camera,
    springs,
    marks: { tip: tip.all, hole: holeMark },
    pose(beat) {
      const is = (...beats: string[]) => beats.includes(beat)
      const plugged = is('snap', 'light', 'admire')
      const lit = is('light', 'admire')
      const lying = is('warn', 'reach', 'hold', 'unplug')
      const carried = is('lift', 'drag')
      trembling = is('hold')
      // The wire goes up, then towards its hole, which draws it in.
      const to: [number, number, number] = lying ? [loose.x, loose.y, loose.z] : is('lift') ? [column(19), 1.1, 2.25] : is('drag') ? [column(13.5), 0.98, 1.65] : [hole.x, top, hole.z]
      springs.move('end', end, to, undefined, { pull: is('snap') ? 7.5 : is('unplug') ? 6 : 4.6 })
      springs.value('lean', lying ? -1.15 : carried ? -0.3 : 0, (v) => (end.rotation.z = v), { pull: 5 })
      if (is('snap')) since = -0.75
      else if (!plugged) since = 99
      drop = is('unplug') ? 0 : 99
      // A step closer to admire the lamp, and back.
      springs.value('near', is('admire') ? 1 : 0, (v) => (on.near = v), { pull: 4.2 })
      springs.value('lamp', lit ? 1 : 0, (v) => (on.lamp = v), { pull: 7 })
      springs.value('alarm', plugged ? 0 : 1, (v) => (on.alarm = v), { pull: 8, wait: plugged ? 0.8 : 0 })
      dots.forEach((dot, i) =>
        springs.value(`dot${i}`, carried ? 1 : 0, (v) => {
          ;(dot.material as MeshBasicMaterial).opacity = v
          dot.scale.setScalar(0.4 + v * 0.6)
        }, { pull: carried ? 10 : 7, wait: carried ? Math.abs(i - 11) * 0.028 : 0 }),
      )
      springs.value('holes', carried ? 1 : 0, (v) => (on.holes = v), { pull: 6 })
      springs.value('trail', is('drag', 'snap') ? (is('drag') ? 1 : 0) : 0, (v) => (on.trail = v), { pull: is('drag') ? 6 : 5 })
      tip.pose(inPicture(camera, ...(is('light') ? view.after : view.rest), view.shape), { hold: is('reach', 'hold', 'lift', 'drag', 'snap'), pull: 4.5 })
    },
    tick(dt, idle) {
      time += dt
      camera.position.lerpVectors(eye, closer, on.near * view.admire.step)
      camera.lookAt(at.lerpVectors(look, closer, on.near * view.admire.turn))
      since += dt
      drop += dt
      // Out of its hole, the wire hops before it falls back.
      const hop = drop < 0.6 ? Math.sin((drop / 0.6) * Math.PI) * 0.9 : 0
      drawn.copy(end.position)
      drawn.y += hop + (trembling ? Math.sin(idle * 38) * 0.018 : 0)
      green.draw(start, drawn, 0.6, end.rotation.z)
      end.updateMatrixWorld(true)
      tip.follow(grip)

      const beat = 0.5 + 0.5 * Math.sin(idle * 5)
      alarm.ink.opacity = on.alarm * (0.6 + 0.4 * beat)
      alarm.all.scale.setScalar(1 + on.alarm * beat * 0.07)
      pulse.visible = idle % 1.6 < 1.1

      ;(strip.material as MeshBasicMaterial).opacity = on.holes * 0.42
      ;(aim.material as MeshBasicMaterial).opacity = on.holes
      aim.scale.setScalar(1 + beat * 0.28)
      // The ring that leaves the hole once the wire is in it.
      const wave = since > 0 && since < 0.7 ? since / 0.7 : 0
      ;(shock.material as MeshBasicMaterial).opacity = wave ? 1 - wave : 0
      shock.scale.setScalar(0.6 + wave * 4)

      const way = tip.all.position
      trail.forEach((dot, i) => {
        const t = (i + 1) / 13
        dot.position.lerpVectors(from, way, t)
        dot.position.y += Math.sin(t * Math.PI) * 0.5
        dot.quaternion.copy(camera.quaternion)
        ;(dot.material as MeshBasicMaterial).opacity = on.trail * (0.15 + t * 0.7)
      })

      const flicker = 1 + Math.sin(idle * 9) * 0.02
      lamp.glass.emissiveIntensity = on.lamp * 3.6
      glow.intensity = on.lamp * 24 * flicker
      shine.material.opacity = on.lamp
      shine.scale.setScalar(1.4 + on.lamp * 1.7 + Math.sin(time * 1.6) * 0.08 * on.lamp)

      // Two sparks, no more.
      const flash = [0, 0.32].map((t) => since - t).find((t) => t >= 0 && t < 0.28)
      const heat = flash === undefined ? 0 : 1 - flash / 0.28
      zap.intensity = 70 * heat ** 2
      flare.material.opacity = heat
      flare.scale.setScalar(1.9 * heat + 0.3)
      const turn = since > 0.3 ? 1.3 : 0
      bits.forEach((bit, i) => {
        bit.visible = flash !== undefined
        const a = i * 2.4 + turn
        const far = (flash ?? 0) * (3.2 + (i % 3))
        bit.position.set(zap.position.x + Math.cos(a) * far, zap.position.y + far * (1.2 - (flash ?? 0) * 3) * (0.4 + (i % 4) / 4), zap.position.z + Math.sin(a) * far)
        bit.scale.setScalar(1.7 * heat + 0.1)
      })
    },
  }
}
