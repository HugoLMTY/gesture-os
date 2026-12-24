// The sets of ApartScene.vue. On the screen, the model: nothing until the scan arrives, then the pair comes apart one kind of part after the other, then one arm shows its hollow.
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three'
import { glasses, HOME } from '../three/glasses'
import { mark, room3D, Springs, type Set3D } from '../three/kit'

const SIDES = [-1, 1] as const
type Vec3 = [number, number, number]

/** A slot on the inner face of the left arm, with a lit edge. */
function hollow() {
  const rim = new MeshBasicMaterial({ color: '#7fe0ff', transparent: true })
  const bed = new MeshStandardMaterial({ color: '#05070a', roughness: 1, transparent: true })
  const all = new Group()
  const box = (size: Vec3, at: Vec3, skin: MeshBasicMaterial | MeshStandardMaterial) => {
    const one = new Mesh(new BoxGeometry(...size), skin)
    one.position.set(...at)
    all.add(one)
  }
  box([0.012, 0.22, 2.2], [0.098, 0.005, -1.5], bed)
  for (const y of [-0.105, 0.115]) box([0.03, 0.035, 2.24], [0.108, y, -1.5], rim)
  for (const z of [-0.4, -2.6]) box([0.03, 0.255, 0.035], [0.108, 0.005, z], rim)
  return {
    all,
    show(v: number) {
      all.visible = v > 0.01
      rim.opacity = bed.opacity = v
    },
  }
}

export function apart(): Set3D {
  const springs = new Springs()
  const { scene, camera } = room3D({ eye: [0, 4.3, 11.9], look: [0, 1.35, 0] })
  const pair = glasses()
  const slot = hollow()
  pair.arms[0].add(slot.all)
  scene.add(pair.all)
  return {
    scene,
    camera,
    springs,
    marks: { slot: mark(pair.arms[0], 0.11, 0.12, -1.5) },
    pose(beat) {
      const is = (...beats: string[]) => beats.includes(beat)
      const empty = is('scan', 'sweep')
      const lenses = !is('scan', 'sweep', 'sent', 'whole', 'pinch', 'back')
      const arms = lenses && !is('lens')
      const show = is('look')
      // Going home, the screws leave first.
      const late = (n: number) => ({ pull: is('back') ? 6.5 : 6, wait: is('back') ? (2 - n) * 0.07 : n === 2 ? 0.25 : 0 })
      const turn = is('turn') ? -0.95 : show ? -1.05 : -0.3
      const at: Vec3 = show ? [1.2, 3.1, -4] : [0, 1.75, 0]
      springs.move('pair', pair.all, at, [show ? 0 : 0.12, turn, 0], { pull: 4.5 })
      springs.move('front', pair.front, [0, 0, lenses ? 0.5 : 0], undefined, late(0))
      SIDES.forEach((side, i) => {
        const [ax, ay, az] = HOME.arm(side)
        const [sx, sy, sz] = HOME.screw(side)
        springs.move(`lens${i}`, pair.lenses[i]!, lenses ? [side * 0.12, -0.15, 2] : [0, 0, 0], [lenses ? -0.12 : 0, 0, 0], late(0))
        let place: Vec3 = arms ? [ax + side * 1.05, ay, az - 0.5] : [ax, ay, az]
        let yaw = arms ? side * 0.16 : 0
        if (show && side < 0) {
          // The left arm comes to the front, seen from inside: this is its place in the picture, brought back into the pair.
          const [x, y, z] = [-2.2 - at[0], 1.45 - at[1], 3.2 - at[2]]
          const [c, s] = [Math.cos(turn), Math.sin(turn)]
          place = [x * c - z * s, y, x * s + z * c]
          yaw = -Math.PI / 2 - turn
        }
        springs.move(`arm${i}`, pair.arms[i]!, place, [0, yaw, 0], late(1))
        springs.move(`screw${i}`, pair.screws[i]!, arms ? [sx + side * 0.45, sy + 0.95, sz] : [sx, sy, sz], [0, arms ? 7 : 0, 0], late(2))
      })
      // The model is built once the scan has crossed over.
      springs.value('there', empty ? 0 : 1, (v) => {
        pair.all.scale.setScalar(Math.max(v, 0.001))
        pair.all.visible = v > 0.08
      }, { pull: 7, wait: is('sent') ? 0.45 : 0 })
      springs.value('big', show ? 1.18 : 1, (v) => pair.arms[0].scale.setScalar(v), { pull: 4.5 })
      springs.value('slot', show ? 1 : 0, (v) => slot.show(v), { pull: 6, wait: show ? 0.25 : 0 })
    },
    tick(_, idle) {
      pair.all.position.y += Math.sin(idle * 1.3) * 0.03
    },
  }
}

/** The real pair, lying on the table: the same one, seen from a little above. */
export function table(): Set3D {
  const { scene, camera } = room3D({ eye: [1.15, 3.9, 7.8], look: [0, 0.55, -0.8], grid: false })
  const pair = glasses()
  pair.all.position.y = 0.9
  pair.all.rotation.y = -0.32
  scene.add(pair.all)
  return { scene, camera, springs: new Springs(), pose() {} }
}
