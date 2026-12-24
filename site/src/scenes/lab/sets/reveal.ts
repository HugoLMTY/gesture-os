// The set of RevealScene.vue: the finished pair on the big screen. It turns with the stick, its glass lights up, and the
// camera comes close while the trigger is held.
import { PointLight, Vector3 } from 'three'
import { glasses, HOME } from '../three/glasses'
import { mark, matter, room3D, Springs, type Set3D } from '../three/kit'

/** The turn of the pair at each beat, in radians: positive shows its front to the right. */
export const TURN: Record<string, number> = { left: -0.82, right: 0.82, lit: -0.2, tag1: -0.34, tag2: 0.56, tag3: -0.5, zoom: -0.16, nope: -0.16, back: 0 }

export function reveal(): Set3D {
  const springs = new Springs()
  const { scene, camera } = room3D({ eye: [0, 3.2, 9.9], look: [0, 1.6, 0] })
  const pair = glasses({ arms: [matter.print(), matter.print()] })
  pair.arms.forEach((arm, i) => arm.position.set(...HOME.arm(i ? 1 : -1)))
  pair.screws.forEach((screw, i) => screw.position.set(...HOME.screw(i ? 1 : -1)))
  const glow = new PointLight('#5fdcff', 0, 0, 2)
  scene.add(pair.all, glow)

  const far = { eye: new Vector3(0, 3.2, 9.9), look: new Vector3(0, 1.6, 0) }
  const near = { eye: new Vector3(1.35, 2.1, 5.3), look: new Vector3(1.1, 1.7, 0) }
  const look = new Vector3()
  return {
    scene,
    camera,
    springs,
    marks: {
      lens: mark(pair.lenses[1], 1.9, 0.3, 0),
      arm: mark(pair.arms[0], 0, 0.15, -1.3),
      brow: mark(pair.front, 0.25, 0.1, 0),
    },
    pose(beat) {
      const is = (...beats: string[]) => beats.includes(beat)
      springs.move('pair', pair.all, [0, 1.7, 0.6], [0.13, TURN[beat] ?? 0, 0], { pull: 5.4 })
      const lit = !is('left', 'right', 'back')
      springs.value('glow', lit ? 1 : 0, (v) => ((pair.glass.emissiveIntensity = v * 2.3), (glow.intensity = v * 16)), { pull: 6, wait: is('lit') ? 0.25 : 0 })
      springs.value(
        'close',
        is('zoom', 'nope') ? 1 : 0,
        (v) => {
          camera.position.lerpVectors(far.eye, near.eye, v)
          camera.lookAt(look.lerpVectors(far.look, near.look, v))
        },
        { pull: is('zoom') ? 4.6 : 5.6 },
      )
    },
    tick(_, idle) {
      pair.all.position.y += Math.sin(idle * 1.2) * 0.035
      const a = pair.all.rotation.y
      glow.position.set(Math.sin(a) * 2.4, 1.9, Math.cos(a) * 2.4)
    },
  }
}
