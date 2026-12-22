import { CapsuleGeometry, CylinderGeometry, Group, MathUtils, Mesh, MeshPhysicalMaterial, Object3D, SphereGeometry, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { SUN, solid, type Springs } from './kit'

type Turn = [number, number, number]
/** Where a finger starts, its thickness, the length of its three bones, how it leaves the palm, then its bends open and pinched. */
interface Finger {
  from: Turn
  thick: number
  bones: number[]
  open: [Turn, number, number]
  pinch: [Turn, number, number]
}
// The hand is seen from its back, the fingers up. The pinch brings the tips of the thumb and the index together.
const FINGERS: Finger[] = [
  { from: [-0.4, 0.3, -0.1], thick: 0.135, bones: [0.42, 0.36, 0.28], open: [[-0.35, 0, 0.95], 0.15, 0.1], pinch: [[-0.88, 0.03, 0.24], 0, 0] },
  { from: [-0.35, 1.02, 0], thick: 0.115, bones: [0.46, 0.29, 0.23], open: [[-0.16, 0, 0.12], 0.16, 0.12], pinch: [[-0.96, 0.07, 0.16], 0.89, 0.59] },
  { from: [-0.12, 1.08, 0.02], thick: 0.12, bones: [0.52, 0.33, 0.24], open: [[-0.1, 0, 0.02], 0.18, 0.12], pinch: [[-0.55, 0, 0.02], 0.62, 0.4] },
  { from: [0.12, 1.03, 0], thick: 0.112, bones: [0.47, 0.31, 0.23], open: [[-0.16, 0, -0.09], 0.22, 0.14], pinch: [[-0.42, 0, -0.06], 0.55, 0.35] },
  { from: [0.34, 0.92, -0.03], thick: 0.098, bones: [0.36, 0.23, 0.2], open: [[-0.2, 0, -0.24], 0.26, 0.16], pinch: [[-0.34, 0, -0.18], 0.5, 0.3] },
]

const spot = new Vector3()

/** A gloved hand. `grip` is where the thumb and the index meet: `hold` puts that point on something. */
export class Hand3D {
  readonly all = new Group()
  private readonly turn = new Group()
  private readonly joints: { joint: Object3D; open: Turn; pinch: Turn }[] = []
  private readonly grip = new Vector3()
  private readonly tips: Object3D[] = []
  private held = 0

  constructor(private key: string, private springs: Springs, { left = false, size = 1 } = {}) {
    const glove = new MeshPhysicalMaterial({ color: '#2b323d', roughness: 0.62, sheen: 0.5, sheenColor: '#6f9ab8', sheenRoughness: 0.45 })
    const seam = new MeshPhysicalMaterial({ color: '#161a21', roughness: 0.55 })
    const lit = new MeshPhysicalMaterial({ color: SUN, roughness: 0.4, emissive: SUN, emissiveIntensity: 0.35 })

    const palm = new RoundedBoxGeometry(0.96, 1.2, 0.4, 10, 0.2)
    const p = palm.getAttribute('position')
    // Narrower at the wrist, and rounded across the back.
    for (let i = 0; i < p.count; i++) {
      const up = p.getY(i) / 1.2 + 0.5
      p.setX(i, p.getX(i) * (0.66 + 0.34 * Math.sqrt(Math.max(up, 0))))
      p.setZ(i, p.getZ(i) * (0.95 - 0.2 * up) - 0.32 * p.getX(i) ** 2)
    }
    palm.computeVertexNormals()
    const back = new Mesh(palm, glove)
    back.position.y = 0.5
    const cuff = new Mesh(new CylinderGeometry(0.27, 0.5, 7, 32), seam)
    cuff.scale.z = 0.72
    cuff.position.y = -3.5
    const heel = new Mesh(new SphereGeometry(0.24, 24, 18), glove)
    heel.scale.set(0.9, 1.35, 0.75)
    heel.position.set(-0.26, 0.3, -0.12)
    this.turn.add(back, cuff, heel)

    FINGERS.forEach((f, n) => {
      let parent: Object3D = this.turn
      let y = 0
      f.bones.forEach((length, b) => {
        const joint = new Object3D()
        if (b) joint.position.y = y
        else joint.position.set(...f.from)
        const thick = f.thick * (1 - b * 0.09)
        const bone = new Mesh(new CapsuleGeometry(thick, length, 8, 20), b === 2 && n < 2 ? lit : glove)
        bone.position.y = length / 2
        joint.add(bone)
        if (b) {
          const knuckle = new Mesh(new SphereGeometry(thick * 1.05, 18, 14), seam)
          knuckle.scale.y = 0.42
          joint.add(knuckle)
        }
        const bend = (list: Finger['open']): Turn => (b ? [-(list[b] as number), 0, 0] : list[0])
        this.joints.push({ joint, open: bend(f.open), pinch: bend(f.pinch) })
        parent.add(joint)
        parent = joint
        y = length
      })
      const tip = new Object3D()
      tip.position.y = y
      parent.add(tip)
      this.tips.push(tip)
    })
    this.all.add(this.turn)
    this.all.scale.set(left ? -size : size, size, size)
    solid(this.all)
    this.bend(1)
    this.turn.updateMatrixWorld(true)
    const [a, b] = [this.tips[0]!.getWorldPosition(new Vector3()), this.tips[1]!.getWorldPosition(new Vector3())]
    this.grip.copy(a.add(b).multiplyScalar(0.5))
    this.turn.position.copy(this.grip).negate()
  }
  private bend(amount: number) {
    for (const { joint, open, pinch } of this.joints) joint.rotation.set(...(open.map((o, i) => MathUtils.lerp(o, pinch[i]!, amount)) as Turn))
  }
  /** Keeps the pinch point on a thing that moves. Called at each tick, after the springs. */
  follow(thing: Object3D) {
    if (this.held < 0.001) return
    this.all.parent!.worldToLocal(thing.getWorldPosition(spot))
    this.all.position.lerp(spot, this.held)
  }
  /** Puts the pinch point there. With `hold`, `follow` takes over. */
  pose(at: Turn, { pinch = false, hold = false, turn = [-0.5, 0, 0] as Turn, pull = 5, wait = 0 } = {}) {
    this.springs.move(this.key, this.all, at, turn, { pull, wait })
    this.springs.value(`${this.key}.hold`, hold ? 1 : 0, (v) => (this.held = v), { pull: hold ? 9 : 5, wait })
    this.springs.value(`${this.key}.pinch`, pinch ? 1 : 0, (v) => this.bend(v), { pull: 9, wait })
  }
}
