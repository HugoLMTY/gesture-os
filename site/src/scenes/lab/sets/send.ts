import {
  CatmullRomCurve3, CircleGeometry, CylinderGeometry, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, RingGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three'
import { board } from '../three/board'
import { glasses, HOME } from '../three/glasses'
import { group, matter, paint, room3D, solid, Springs, SUN, type Set3D } from '../three/kit'

const SIDES = [-1, 1] as const
/** 1 unit of the table is 4 cm: the pair is 148 mm wide at this scale. */
const LIFE = 0.65
/** The pair seen through, with an invented circuit in one arm (as in sets.ts, denser: it stands on bright wood). */
function seenThrough() {
  const plan = matter.plan()
  plan.color.set('#2f9fe8')
  plan.opacity = 0.55
  const pair = glasses({ arms: [plan, plan] })
  pair.front.traverse((o) => o instanceof Mesh && (o.material = plan))
  pair.glass.opacity = 0.4
  SIDES.forEach((side, i) => {
    pair.arms[i]!.position.set(...HOME.arm(side))
    pair.screws[i]!.position.set(...HOME.screw(side))
  })
  const card = board(2.1, 0.32)
  card.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(0, 0, 1), new Vector3(1, 0, 0), new Vector3(0, 1, 0)))
  card.position.set(0.02, 0, -1.4)
  pair.arms[1]!.add(card)
  const cell = solid(new Mesh(new CylinderGeometry(0.2, 0.2, 0.1, 32), matter.steel()))
  cell.rotation.z = Math.PI / 2
  cell.position.set(-0.02, 0, -1.4)
  pair.arms[0]!.add(cell)
  const wire = (colour: string, y: number) => {
    const line = Array.from({ length: 15 }, (_, i) => {
      const x = (i / 7 - 1) * 2.62
      return new Vector3(x, y + 0.1 * Math.cos(x * 2.4), -0.055 * x * x - 0.14)
    })
    const ends = SIDES.map((side) => new Vector3(side * 2.64, 0.56, -1))
    return new Mesh(new TubeGeometry(new CatmullRomCurve3([ends[0]!, ...line, ends[1]!]), 90, 0.034, 8), new MeshStandardMaterial({ color: colour, roughness: 0.4 }))
  }
  pair.all.add(wire('#e0382f', 0.74), wire('#2fbf62', 0.66))
  return pair
}

/** The camera of the phone: a real table, the circuit that stands on it, and the phone that walks around. */
export function reality(): Set3D {
  const springs = new Springs()
  const { scene, camera } = room3D({ grid: false })
  camera.fov = 38
  const wood = paint(1024, 1024, (c) => {
    c.fillStyle = '#b07f50'
    c.fillRect(0, 0, 1024, 1024)
    for (let i = 0; i < 260; i++) {
      c.fillStyle = `rgb(${i % 3 ? '95 60 32' : '225 180 130'} / ${0.05 + (i % 5) * 0.02})`
      c.fillRect(0, (i * 397) % 1024, 1024, 1 + (i % 4))
    }
    c.fillStyle = 'rgb(60 36 18 / 0.5)'
    for (const y of [256, 512, 768]) c.fillRect(0, y, 1024, 3)
  })
  const table = new Mesh(new PlaneGeometry(26, 18), new MeshStandardMaterial({ map: wood, roughness: 0.55 }))
  table.rotation.x = -Math.PI / 2
  table.position.y = -0.02
  const wall = new Mesh(new PlaneGeometry(60, 30), new MeshStandardMaterial({ color: '#6f7f8c', roughness: 1 }))
  wall.position.set(0, 8, -14)
  const china = new MeshStandardMaterial({ color: '#ef6a4c', roughness: 0.35 })
  const cup = new Mesh(new LatheGeometry([[0, 0], [0.85, 0], [0.95, 0.1], [1, 1.9], [0.9, 1.9], [0.84, 0.25], [0, 0.2]].map(([x, y]) => new Vector2(x, y)), 48), china)
  const handle = new Mesh(new TorusGeometry(0.5, 0.12, 14, 30), china)
  handle.position.set(-1.1, 1, 0)
  const coffee = new Mesh(new CylinderGeometry(0.88, 0.88, 0.02, 40), new MeshStandardMaterial({ color: '#2c1509', roughness: 0.15 }))
  coffee.position.y = 1.6
  const mug = solid(group(cup, handle, coffee))
  mug.position.set(-1.4, 0, -3.4)
  const pair = seenThrough()
  const ink = () => new MeshBasicMaterial({ color: SUN, transparent: true, depthWrite: false })
  const ring = new Mesh(new RingGeometry(2.1, 2.2, 72), ink())
  const pulse = new Mesh(new RingGeometry(2.1, 2.17, 72), ink())
  for (const flat of [ring, pulse]) flat.rotation.x = -Math.PI / 2
  ring.position.y = 0.02
  pulse.position.y = 0.03
  // What the phone has understood of the table, before anything is put on it.
  const seen = new MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false })
  const dot = new CircleGeometry(0.075, 14)
  const dots = group(
    ...Array.from({ length: 49 }, (_, i) => {
      const one = new Mesh(dot, seen)
      one.rotation.x = -Math.PI / 2
      one.position.set(((i % 7) - 3) * 0.85, 0.01, (Math.floor(i / 7) - 3) * 0.85)
      return one
    }),
  )
  scene.add(table, wall, mug, dots, ring, pulse, pair.all)

  const eye = { angle: 0, far: 0, high: 0, look: 0 }
  let found = 1
  let out = 1
  return {
    scene,
    camera,
    springs,
    pose(beat) {
      const is = (...beats: string[]) => beats.includes(beat)
      const here = is('place', 'walk', 'near')
      const before = is('plan', 'press', 'lift', 'drag', 'cross')
      springs.value('grow', here ? LIFE : 0.001, (v) => ((pair.all.visible = v > 0.02), pair.all.scale.setScalar(v)), { pull: here ? 6 : 9 })
      springs.move('pair', pair.all, [0, here ? 0.66 : 3, 1.2], [0, -0.32, 0])
      springs.value('ring', here ? 1 : before ? 0.3 : 0, (v) => (ring.material.opacity = v), { pull: 6 })
      springs.value('pulse', here ? 1 : 0, (v) => (pulse.scale.setScalar(1 + v * 0.7), (pulse.material.opacity = here ? (1 - v) * 0.9 : 0)), { pull: here ? 3.4 : 40, wait: here ? 0.25 : 0 })
      springs.value('found', before ? 1 : 0, (v) => (found = v), { pull: 5 })
      // The phone walks around: the pair stays on its table.
      const walk = { walk: [-0.75, 12.6, 8.4, 0.1], near: [0.9, 12.2, 7.2, 0.2] }[beat] ?? [0, 11.8, 8.3, 0]
      for (const [i, key] of (['angle', 'far', 'high', 'look'] as const).entries()) springs.value(key, walk[i]!, (v) => (eye[key] = v), { pull: 4 })
      springs.value('out', 1, (v) => (out = v))
    },
    tick(_, idle) {
      // A phone is never quite still in a hand.
      const a = eye.angle + Math.sin(idle * 0.9) * 0.016 * out
      camera.position.set(Math.sin(a) * eye.far, eye.high + Math.sin(idle * 1.3) * 0.05, Math.cos(a) * eye.far)
      camera.lookAt(0, eye.look, 0)
      seen.opacity = found * (0.55 + Math.sin(idle * 4) * 0.2)
      dots.visible = found > 0.02
    },
  }
}
