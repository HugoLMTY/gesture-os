<!-- 14:00, in a shop. A bag in one hand, the other in the air: the wrist turns the armchair on the aisle screen, a pinch
     drags a fabric on it, another one pulls the seat cushion out for a close look. -->
<template>
  <!-- The aisle: shelves, the sign, and the same armchair for real -->
  <svg class="s-o d-jsh-aisle d-z1 d-scenery" viewBox="0 0 1000 520" :style="at(0, 0, 1000, 520)">
    <path class="d-jsh-floor" d="M-20 500H1020" />
    <path class="d-jsh-wood" d="M22 70V500M164 70V500M22 172H164M22 292H164M22 412H164" />
    <g v-for="(c, i) in ROLLS" :key="i" :transform="`translate(36 ${c[0]})`">
      <rect class="d-jsh-roll" width="112" height="26" rx="13" :style="{ fill: FABRICS[c[1]] }" />
      <ellipse class="d-jsh-roll__end" cx="100" cy="13" rx="7" ry="10" />
    </g>
    <g v-for="(c, i) in CUSHIONS" :key="i">
      <rect class="d-jsh-roll" :x="c[0]" :y="c[1]" width="52" height="50" rx="16" :style="{ fill: FABRICS[c[2]] }" />
      <rect :x="c[0]" :y="c[1]" width="52" height="50" rx="16" :fill="`url(#d-jsh-p${c[2]})`" />
    </g>
    <path class="d-jsh-pot" d="M84 412l6-30h34l6 30z" />
    <g class="d-jsh-plant">
      <path class="d-jsh-leaf" d="M107 382q-42-10-44-46q36 2 44 46zM107 382q40-14 38-52q-34 6-38 52zM107 382q-14-38 2-64q20 26-2 64z" />
    </g>
    <path class="d-jsh-pot" d="M50 500v-52h88v52z" />
    <path class="d-jsh-cord" d="M850 -30V34M938 -30V34" />
    <g class="d-jsh-hang">
      <rect class="d-jsh-sign" x="832" y="34" width="124" height="52" rx="10" />
      <text class="d-jsh-sign__text" x="894" y="69">{{ fr ? 'Salon' : 'Living' }}</text>
    </g>
    <path class="d-jsh-plinth" d="M740 470H998V500H740z" />
    <g :style="{ '--d-jsh-fab': FABRICS[0] }">
      <template v-for="(b, i) in real" :key="i">
        <path v-if="b.leg" class="d-jsh-leg" :d="b.leg" />
        <Solid v-else :b="b" pattern="url(#d-jsh-p0)" />
      </template>
    </g>
    <path class="d-jsh-string" d="M794 340q-20 4-20 30" />
    <g class="d-jsh-tag">
      <path class="d-jsh-tag__card" d="M774 366l30 14v42h-60v-42z" />
      <circle class="d-jsh-tag__hole" cx="774" cy="378" r="4" />
      <text x="774" y="410">240 €</text>
    </g>
  </svg>

  <i class="s-o d-jsh-stand d-z2 d-scenery" :style="at(388, 476, 140, 28)" />
  <div class="s-o d-tv d-jsh-screen d-z2 d-scenery" :style="at(196, 40, 524, 436)" />

  <!-- What the screen shows -->
  <svg class="s-o d-jsh-show d-z2 d-scenery" viewBox="0 0 524 436" :style="at(196, 40, 524, 436)">
    <defs>
      <pattern id="d-jsh-p0" width="8" height="8" patternUnits="userSpaceOnUse" :patternTransform="`translate(${drift} 0)`">
        <path class="d-jsh-weave" d="M0 2h4M4 6h4M2 4v4M6 0v4" />
      </pattern>
      <pattern id="d-jsh-p1" width="14" height="14" patternUnits="userSpaceOnUse" :patternTransform="`translate(${drift} 0)`">
        <path class="d-jsh-stripe" d="M4 0v14" />
      </pattern>
      <pattern id="d-jsh-p2" width="15" height="15" patternUnits="userSpaceOnUse" :patternTransform="`translate(${drift} 0)`">
        <circle class="d-jsh-spot" cx="4" cy="4" r="2.6" />
        <circle class="d-jsh-spot" cx="11.5" cy="11.5" r="2.6" />
      </pattern>
      <clipPath id="d-jsh-spread">
        <circle :cx="from[0]" :cy="from[1]" :r="radius" />
      </clipPath>
    </defs>

    <text class="d-jsh-name" x="24" y="40">{{ fr ? 'Fauteuil Nid' : 'Nest armchair' }}</text>
    <text :key="`r${fabric}`" class="d-jsh-ref d-jsh-new" x="24" y="64">{{ refs[fabric] }}</text>
    <text :key="`p${fabric}`" class="d-jsh-price d-jsh-new" x="500" y="46">{{ PRICES[fabric] }} €</text>

    <!-- The turntable and its angle -->
    <ellipse class="d-jsh-disc d-jsh-disc--side" :cx="CX" :cy="CY + 11" rx="150" ry="43" />
    <ellipse class="d-jsh-disc" :cx="CX" :cy="CY" rx="150" ry="43" />
    <ellipse class="d-jsh-ticks" :cx="CX" :cy="CY + 4" rx="174" ry="54" />
    <path class="d-jsh-arc" :d="arc" />
    <circle class="d-jsh-knob" :cx="knob[0]" :cy="knob[1]" r="8" />
    <g class="d-jsh-deg" :class="{ on: is('turn', 'around') }">
      <rect x="388" y="306" width="78" height="32" rx="16" />
      <text x="427" y="328">{{ Math.round(angle) }}°</text>
    </g>

    <g class="d-jsh-chair" :class="{ 'd-jsh-chair--dim': is('look') }">
      <g v-for="(layer, n) in layers" :key="n" :clip-path="n ? 'url(#d-jsh-spread)' : undefined" :style="{ '--d-jsh-fab': FABRICS[layer] }">
        <template v-for="(b, i) in chair" :key="i">
          <path v-if="b.leg" class="d-jsh-leg" :d="b.leg" />
          <Solid v-else :b="b" :pattern="`url(#d-jsh-p${layer})`" :class="{ 'd-jsh-gone': b.seat && is('look'), 'd-jsh-home': b.seat && is('drop') }" />
        </template>
      </g>
    </g>
    <path class="d-jsh-held" :class="{ on: is('grab') }" :d="seatHull" />
    <circle v-if="span('dye', 'dye') || is('away')" :key="beat" class="d-jsh-edge" :cx="from[0]" :cy="from[1]" :r="radius" />

    <!-- The three fabrics -->
    <g v-for="(f, i) in FABRICS" :key="i" class="d-jsh-pick" :class="{ off: is('look') }" :style="{ transform: `translate(${SWATCH[i]}px, 392px)` }">
      <circle class="d-jsh-pick__ring" :class="{ on: i === fabric }" r="33" />
      <g class="d-jsh-pick__chip" :class="{ hover: i === 2 && is('reach'), empty: i === 2 && is('pinch', 'drag') }">
        <circle class="d-jsh-swatch" r="25" :style="{ fill: f }" />
        <circle r="25" :fill="`url(#d-jsh-p${i})`" />
      </g>
    </g>

    <!-- The close look -->
    <g class="d-jsh-loupe" :class="{ on: is('look') }">
      <path class="d-jsh-lead" d="M236 226L362 164" />
      <circle class="d-jsh-swatch" cx="432" cy="146" r="72" :style="{ fill: FABRICS[2] }" />
      <g transform="translate(432 146) scale(3.4)">
        <circle r="21" fill="url(#d-jsh-p2)" />
      </g>
      <circle class="d-jsh-loupe__rim" cx="432" cy="146" r="72" />
      <text class="d-jsh-matter" x="432" y="246">{{ fr ? 'Laine' : 'Wool' }}</text>
      <text class="d-jsh-ref" x="432" y="269" style="text-anchor: middle">{{ fr ? 'housse amovible' : 'removable cover' }}</text>
    </g>
    <!-- The cushion, out of the chair -->
    <g class="d-jsh-out" :class="{ on: is('look'), back: is('drop'), up: is('look') }" :style="{ transform: outAt, '--d-jsh-fab': FABRICS[2] }">
      <Solid :b="part" pattern="url(#d-jsh-p2)" />
      <path class="d-jsh-zip" :class="{ on: is('look') }" :d="part.zip" />
    </g>
  </svg>

  <div class="s-o d-jsh-cam d-z2 d-scenery" :style="at(396, 20, 124, 34)">
    <i class="d-jsh-cam__lens" />
    <span>{{ fr ? '1 main' : '1 hand' }}</span>
    <i class="d-jsh-cam__dot" :class="{ on: !is('away') }" />
  </div>

  <!-- The other hand is busy: a bent arm, a fist closed on the two handles of a bag -->
  <svg class="s-o d-jsh-bag d-z3" viewBox="0 0 220 220" :style="at(92, 300, 220, 220)">
    <path class="d-jsh-sleeve" d="M-6 250L26 150L84 78" />
    <path class="d-jsh-cuff" d="M72 93L86 76" />
    <path class="d-jsh-palm" d="M90 70L104 54" />
    <g class="d-jsh-swing">
      <path class="d-jsh-handle" d="M92 114C86 72 100 58 110 60M140 114C146 72 128 56 116 60" />
      <path class="d-jsh-paper" d="M70 110h92l10 94H60z" />
      <path class="d-jsh-fold" d="M70 110l14 12h64l14-12M140 122l8 82" />
    </g>
    <path v-for="i in 4" :key="i" class="d-jsh-finger" :d="`M${96 + i * 6} ${40 + i * 7}l20 -3`" />
    <path class="d-jsh-thumb" d="M96 56L118 74" />
  </svg>

  <!-- The turn of the wrist -->
  <svg class="s-o d-jsh-wrist d-z3" viewBox="0 0 220 220" :style="at(575, 175, 220, 220, { show: is('turn', 'around') })">
    <g :key="beat" :transform="is('around') ? 'translate(220 0) scale(-1 1)' : undefined">
      <path class="d-jsh-wrist__arc" pathLength="1" d="M42 46A94 94 0 0 1 194 72" />
      <path class="d-jsh-wrist__tip" d="M196 46l-1 30-27-10" />
    </g>
  </svg>

  <!-- The fabric, taken between two fingers -->
  <div class="s-o d-jsh-chip d-z3" :style="at(chipAt[0], chipAt[1], 70, 70, { show: is('pinch', 'drag'), turn: is('drag') ? -14 : 0, scale: is('pinch', 'drag') ? 1 : 0.5 })">
    <svg viewBox="-31 -31 62 62">
      <circle class="d-jsh-swatch" r="28" :style="{ fill: FABRICS[2] }" />
      <circle r="28" fill="url(#d-jsh-p2)" />
    </svg>
  </div>

  <!-- Where the hand takes hold -->
  <div class="s-o d-jsh-ring d-z3" :class="{ 'd-jsh-ring--got': is('pinch', 'drag', 'grab', 'look'), 'd-jsh-ring--drop': is('dye', 'drop') }" :style="at(point[0], point[1], 0, 0, { show: !is('turn', 'around', 'away') })">
    <i /><span :key="beat" />
  </div>

  <Hand class="d-jsh-hand d-z3" :x="hand[0]" :y="hand[1]" :turn="hand[2]" :size="190" :show="!is('away')" :pinch="is('pinch', 'drag', 'grab', 'look')" />
</template>

<script lang="ts">
export const score = {
  beats: ['hello', 'turn', 'around', 'reach', 'pinch', 'drag', 'dye', 'grab', 'look', 'drop', 'away'],
  rest: 'look',
  pace: 950,
  close: true,
}
</script>

<script setup lang="ts">
import { computed, h, onBeforeUnmount, ref, watch, type FunctionalComponent } from 'vue'
import { at, stopped } from '../../stage/beats'
import Hand from '../../stage/Hand.vue'
import { useScene } from '../../stage/scene'

const { is, span, beat, fr } = useScene()

// Mint weave, blue stripes, coral dots: the pinch takes the last one.
const FABRICS = ['var(--s-mint)', 'var(--s-blue)', 'var(--s-coral)']
const PRICES = [240, 260, 280]
const SWATCH = [130, 220, 310]
const refs = computed(() =>
  fr.value ? ['Tissé menthe · N-01', 'Rayé bleu · N-02', 'Pois corail · N-03'] : ['Mint weave · N-01', 'Blue stripe · N-02', 'Coral dots · N-03'],
)
const ROLLS: [number, number][] = [[142, 2], [114, 1], [86, 0]]
const CUSHIONS: [number, number, number][] = [[34, 238, 1], [96, 238, 2], [36, 358, 0]]

// ---- the armchair: a few convex blocks in space, x to its right, y up, z to its front, seen from a little above.
type P2 = [number, number]
type P3 = [number, number, number]
type Block = P3[][]
interface Shape {
  leg?: string
  faces: { d: string; shade: string; cap: boolean }[]
  hull: string
  seat?: boolean
  /** The zip of a cushion's cover, along its front. */
  zip?: string
}
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** A rectangle in x and y with rounded corners: `top` for the two upper ones, `low` for the two others. */
function rounded(x0: number, x1: number, y0: number, y1: number, top: number, low = 5): P2[] {
  const corner = (cx: number, cy: number, r: number, start: number): P2[] =>
    [0, 1, 2, 3].map((i) => {
      const t = ((start + i * 30) * Math.PI) / 180
      return [cx + Math.cos(t) * r, cy + Math.sin(t) * r]
    })
  return [
    ...corner(x1 - low, y0 + low, low, -90),
    ...corner(x1 - top, y1 - top, top, 0),
    ...corner(x0 + top, y1 - top, top, 90),
    ...corner(x0 + low, y0 + low, low, 180),
  ]
}
/** An outline in x and y, pushed from `z0` to `z1`: its two ends, then its sides. */
function extrude(outline: P2[], z0: number, z1: number): Block {
  const back: P3[] = outline.map(([x, y]) => [x, y, z0])
  const front: P3[] = outline.map(([x, y]) => [x, y, z1])
  return [back, front, ...outline.map((_, i): P3[] => {
    const j = (i + 1) % outline.length
    return [back[i]!, back[j]!, front[j]!, front[i]!]
  })]
}
const BASE = extrude(rounded(-108, 108, 30, 72, 8), -88, 90)
const BACK = extrude(rounded(-112, 112, 66, 232, 64), -94, -56)
const PAD = extrude(rounded(-66, 66, 104, 196, 30, 16), -56, -30)
const LEFT = extrude(rounded(-116, -72, 68, 146, 21), -56, 94)
const RIGHT = extrude(rounded(72, 116, 68, 146, 21), -56, 94)
const SEAT = extrude(rounded(-70, 70, 72, 110, 14, 10), -56, 96)
const FEET: P2[] = [[-92, -74], [92, -74], [-92, 76], [92, 76]]

const LIFT = 0.34
const LIGHT: P3 = [-0.45, 0.72, 0.53]
const turned = ([x, y, z]: P3, a: number): P3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)]
const path = (list: P2[], closed = true) => 'M' + list.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + (closed ? 'Z' : '')

/** The outline of a convex block once flat. */
function hull(points: P2[]): P2[] {
  const sorted = [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1])
  const half = (list: P2[]) => {
    const out: P2[] = []
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out[out.length - 2]!, out[out.length - 1]!]
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break
        out.pop()
      }
      out.push(p)
    }
    return out.slice(0, -1)
  }
  return [...half(sorted), ...half([...sorted].reverse())]
}

/** The armchair at `angle` degrees, its feet on (`x`, `y`): what to draw, from far to near. */
function armchair(angle: number, x: number, y: number, k: number, lift = LIFT): Shape[] {
  const a = (angle * Math.PI) / 180
  const view: P3 = [0, Math.sin(lift), Math.cos(lift)]
  const flat = ([px, py, pz]: P3): P2 => [x + px * k, y + (pz * Math.sin(lift) - py * Math.cos(lift)) * k]
  const solid = (block: Block, seat?: boolean): Shape => {
    const all = block.map((f) => f.map((p) => turned(p, a)))
    const points = all.flat()
    const middle = points.reduce<P3>((m, p) => [m[0] + p[0] / points.length, m[1] + p[1] / points.length, m[2] + p[2] / points.length], [0, 0, 0])
    const faces = all.flatMap((f, i) => {
      // Two points apart enough to give a sure normal.
      const step = Math.max(1, Math.floor(f.length / 3))
      let n = cross(sub(f[step]!, f[0]!), sub(f[step * 2]!, f[0]!))
      const length = Math.hypot(...n)
      const out = dot(n, sub(f[0]!, middle)) < 0 ? -1 : 1
      n = [(n[0] * out) / length, (n[1] * out) / length, (n[2] * out) / length]
      if (dot(n, view) <= 0.001) return []
      return [{ d: path(f.map(flat)), shade: `${Math.round(38 * (1 - Math.max(0, dot(n, LIGHT))))}%`, cap: i < 2 }]
    })
    const zip = seat && Math.cos(a) > 0 ? path([flat(turned([-60, 88, 96], a)), flat(turned([60, 88, 96], a))], false) : ''
    return { faces, hull: path(hull(points.map(flat))), seat, zip }
  }
  const depth = ([px, pz]: P2) => turned([px, 0, pz], a)[2]
  const legs = [...FEET]
    .sort((p, q) => depth(p) - depth(q))
    .map(([px, pz]): Shape => ({ leg: path([flat(turned([px, 34, pz], a)), flat(turned([px * 1.09, 3, pz * 1.09], a))], false), faces: [], hull: '' }))
  const sides = [solid(LEFT), solid(SEAT, true), solid(RIGHT)]
  if (Math.sin(a) > 0) sides.reverse()
  const back = [solid(BACK), solid(PAD)]
  const body = Math.cos(a) > 0 ? [...back, ...sides] : [...sides, ...back.reverse()]
  return [...legs, solid(BASE), ...body]
}

/** A block: its faces in the fabric's colour, the pattern over them, its outline. */
const Solid: FunctionalComponent<{ b: Shape; pattern: string }> = ({ b, pattern }) =>
  h('g', [
    ...b.faces.map((f) => h('path', { class: 'd-jsh-face', d: f.d, style: { '--d-jsh-shade': f.shade } })),
    h('path', { d: b.hull, fill: pattern }),
    ...b.faces.filter((f) => f.cap).map((f) => h('path', { class: 'd-jsh-seam', d: f.d })),
    h('path', { class: 'd-jsh-hull', d: b.hull }),
  ])
Solid.props = ['b', 'pattern']

// ---- what moves frame by frame: an outline that CSS would squash between two angles.
/** A number that glides to `target`, in the time of a move. */
function glide(target: () => number, time = 1) {
  const value = ref(target())
  let frame = 0
  function to(end: number, from = value.value) {
    cancelAnimationFrame(frame)
    if (stopped.value) return void (value.value = end)
    value.value = from
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / (score.pace * time)))
      value.value = from + (end - from) * t * t * (3 - 2 * t)
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  }
  watch(target, (end) => to(end))
  onBeforeUnmount(() => cancelAnimationFrame(frame))
  return { value, to }
}

const CX = 220
const CY = 296
const START = -28
const ANGLES: Record<string, number> = { turn: 62, around: 158 }
const { value: angle } = glide(() => ANGLES[beat.value] ?? START)
const { value: partAngle } = glide(() => (is('look') ? 26 : START))
const { value: partLift } = glide(() => (is('look') ? 0.68 : LIFT))
const chair = computed(() => armchair(angle.value, CX, CY, 0.9))
const real = armchair(-32, 872, 472, 0.86)
const drift = computed(() => ((angle.value - START) * 0.5).toFixed(1))

const onDisc = (deg: number): P2 => [CX + Math.sin((deg * Math.PI) / 180) * 174, CY + 4 + Math.cos((deg * Math.PI) / 180) * 54]
const knob = computed(() => onDisc(angle.value))
const arc = computed(() => path(Array.from({ length: 25 }, (_, i) => onDisc(START + ((angle.value - START) * i) / 24)), false))

// The cushion: where it is in the chair, and the same block turned on its own once out.
const seat = armchair(START, CX, CY, 0.9).find((s) => s.seat)!
const seatHull = seat.hull
const part = computed(() => armchair(partAngle.value, CX, CY, 0.9, partLift.value).find((s) => s.seat)!)
/** The middle of the block, wherever the two turns take it, so that it grows around one point. */
const middle = (angle: number, lift: number): P2 => {
  const [x, y, z] = turned([0, 91, 20], (angle * Math.PI) / 180)
  return [CX + x * 0.9, CY + (z * Math.sin(lift) - y * Math.cos(lift)) * 0.9]
}
const SEAT_AT = middle(START, LIFT)
const outAt = computed(() => {
  const [to, k] = is('look') ? [[170, 236] as P2, 1.6] : [SEAT_AT, 1]
  const [x, y] = middle(partAngle.value, partLift.value)
  return `translate(${to[0]}px, ${to[1]}px) scale(${k}) translate(${-x}px, ${-y}px)`
})

// ---- the fabric: the new one spreads over the old one, from the point touched.
const fabricOf = () => (span('dye', 'drop') ? 2 : 0)
const fabric = computed(fabricOf)
const under = ref(fabric.value)
const from = ref<P2>([236, 140])
const FULL = 420
const { value: radius, to: spread } = glide(() => FULL)
watch(fabric, (_, old) => {
  under.value = old
  // Back to the first one from its swatch, for the next person.
  from.value = fabric.value ? [236, 140] : [SWATCH[0]!, 392]
  // Just past the chair's farthest point, so that the front is seen crossing it.
  spread(fabric.value ? 210 : 380, 0)
})
const layers = computed(() => [under.value, fabric.value])

// ---- on the stage. The pinch is at (55, 59) of the hand's box.
const onScreen = (x: number, y: number): P2 => [196 + x, 40 + y]
const POINTS: Record<string, P2> = {
  hello: onScreen(469, 235),
  turn: onScreen(452, 214),
  around: onScreen(452, 214),
  reach: onScreen(310, 392),
  pinch: onScreen(310, 392),
  drag: onScreen(236, 140),
  dye: onScreen(236, 140),
  grab: onScreen(214, 236),
  look: onScreen(255, 262),
  drop: onScreen(214, 236),
  away: onScreen(469, 235),
}
const point = computed(() => POINTS[beat.value]!)
const HANDS: Record<string, [number, number, number]> = {
  hello: [610, 216, 0],
  turn: [610, 218, 40],
  around: [592, 214, -40],
  reach: [468, 392, 0],
  pinch: [451, 373, 0],
  drag: [377, 121, 0],
  dye: [430, 140, 10],
  grab: [355, 217, 0],
  look: [396, 243, -8],
  drop: [378, 250, 0],
  away: [640, 420, 12],
}
const hand = computed(() => HANDS[beat.value]!)
const chipAt = computed<P2>(() => {
  const [x, y] = is('drag', 'dye') ? POINTS.drag! : POINTS.pinch!
  return [x - 46, y - 44]
})
</script>
