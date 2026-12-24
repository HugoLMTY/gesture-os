// The set of RevealScene.vue: the finished pair on the big screen. It turns with the stick, comes apart with the
// trigger, and the camera comes close while the right stick is pushed.
import { MathUtils, PointLight, Vector3 } from 'three'
import { glasses, HOME } from '../three/glasses'
import { mark, matter, room3D, Springs, type Set3D } from '../three/kit'

const SIDES = [-1, 1] as const
/** The turn of the pair at each beat, in radians: positive shows its front to the right. */
const TURN: Record<string, number> = { left: -0.82, right: 0.82, tag1: -0.34, tag2: 0.56, shut: -0.3, half: -0.58, open: -0.78, close: -0.3, zoom: -0.16, nope: -0.16, back: 0 }
/** How far the trigger is pressed: it is also how far the pair is open. */
export const PRESS: Record<string, number> = { half: 0.45, open: 1 }

export function reveal(): Set3D {
  const springs = new Springs()
  const { scene, camera } = room3D({ eye: [0, 3.2, 9.9], look: [0, 1.6, 0] })
  const pair = glasses({ arms: [matter.print(), matter.print()] })
  const glow = new PointLight('#5fdcff', 0, 0, 2)
  scene.add(pair.all, glow)

  // The same parts, the same way out, as at 07:30: lenses first, then the arms, then the screws.
  const apart = (v: number) => {
    const part = (from: number) => MathUtils.clamp((v - from) / (0.8 - from * 0.5), 0, 1)
    const [lenses, arms, screws] = [part(0), part(0.12), part(0.25)]
    pair.front.position.z = 0.5 * lenses
    SIDES.forEach((side, i) => {
      const [ax, ay, az] = HOME.arm(side)
      const [sx, sy, sz] = HOME.screw(side)
      pair.lenses[i]!.position.set(side * 0.12 * lenses, -0.1 * lenses, 1.8 * lenses)
      pair.lenses[i]!.rotation.x = -0.12 * lenses
      pair.arms[i]!.position.set(ax + side * 0.95 * arms, ay, az - 0.5 * arms)
      pair.arms[i]!.rotation.y = side * 0.16 * arms
      pair.screws[i]!.position.set(sx + side * 0.4 * screws, sy + 0.8 * screws, sz)
      pair.screws[i]!.rotation.y = 7 * screws
    })
  }

  // Three places of the camera: the sofa, a step back while the pair is open, and close.
  const far = { eye: new Vector3(0, 3.2, 9.9), look: new Vector3(0, 1.6, 0) }
  const wide = { eye: new Vector3(0, 4.3, 11.8), look: new Vector3(0, 1.3, 0.3) }
  const near = { eye: new Vector3(1.35, 2.1, 5.3), look: new Vector3(1.1, 1.7, 0) }
  const look = new Vector3()
  let back = 0
  let close = 0
  const aim = () => {
    camera.position.lerpVectors(far.eye, wide.eye, back).lerp(near.eye, close)
    camera.lookAt(look.lerpVectors(far.look, wide.look, back).lerp(near.look, close))
  }
  return {
    scene,
    camera,
    springs,
    marks: {
      lens: mark(pair.lenses[1], 1.9, 0.3, 0),
      arm: mark(pair.arms[0], 0, 0.15, -1.3),
    },
    pose(beat) {
      const is = (...beats: string[]) => beats.includes(beat)
      // Open, it turns three quarters and slides left: the arms show their length and everything stays in the screen.
      springs.move('pair', pair.all, [-0.9 * (PRESS[beat] ?? 0), 1.7, 0.6], [0.13, TURN[beat] ?? 0, 0], { pull: 5.4 })
      const lit = !is('left', 'right', 'back')
      springs.value('glow', lit ? 1 : 0, (v) => ((pair.glass.emissiveIntensity = v * 2.3), (glow.intensity = v * 16)), { pull: 6, wait: is('tag1') ? 0.2 : 0 })
      springs.value('open', PRESS[beat] ?? 0, apart, { pull: 5.6 })
      springs.value('back', is('half', 'open') ? 1 : 0, (v) => ((back = v), aim()), { pull: 5.6 })
      springs.value('close', is('zoom', 'nope') ? 1 : 0, (v) => ((close = v), aim()), { pull: is('zoom') ? 4.6 : 5.6 })
    },
    tick(_, idle) {
      pair.all.position.y += Math.sin(idle * 1.2) * 0.035
      const a = pair.all.rotation.y
      glow.position.set(Math.sin(a) * 2.4, 1.9, Math.cos(a) * 2.4)
    },
  }
}
