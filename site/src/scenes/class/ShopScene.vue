<!-- A shop's screen: the wrist turns an armchair on its turntable, a pinch on a finish changes its fabric. -->
<template>
  <svg class="s-o d-pm-aisle d-z1 d-scenery" viewBox="0 0 1000 520" :style="at(0, 0, 1000, 520)">
    <path class="d-pm-floor" d="M20 494H980" />
    <!-- Shelves of cushions with their price tags. -->
    <path class="d-pm-wood" d="M36 90V494M204 90V494M36 190h168M36 300h168M36 410h168" />
    <g v-for="(c, i) in CUSHIONS" :key="i">
      <rect class="d-pm-cushion" :x="c[0]" :y="c[1]" width="66" height="60" rx="18" :fill="c[2]" />
    </g>
    <path v-for="y in [198, 308, 418]" :key="y" class="d-pm-tag" :d="`M62 ${y}h44v20H62zM134 ${y}h44v20h-44z`" />
    <!-- Bolts of fabric in the four finishes. -->
    <path class="d-pm-wood" d="M812 180V494M968 180V494M812 494h156" />
    <g v-for="(c, i) in FINISHES" :key="c">
      <rect class="d-pm-bolt" x="806" :y="214 + i * 68" width="168" height="48" rx="24" :fill="c" />
      <ellipse class="d-pm-bolt__end" cx="950" :cy="238 + i * 68" rx="12" ry="17" />
    </g>
    <!-- The sign that hangs over the aisle. -->
    <path class="d-pm-floor" d="M848 6v40M932 6v40" />
    <rect class="d-pm-sign" x="826" y="46" width="128" height="62" rx="10" />
    <text class="d-pm-sign__text" x="890" y="87">{{ fr ? 'Salon' : 'Living' }}</text>
    <path class="d-pm-stand" d="M500 416v72M430 492h140" />
  </svg>
  <div class="s-o d-tv d-pm-screen d-z2 d-scenery" :style="at(244, 16, 512, 404)" />
  <svg class="s-o d-pm-show d-z2 d-scenery" viewBox="0 0 512 404" :style="at(244, 16, 512, 404)">
    <text class="d-pm-name" x="28" y="46">{{ fr ? 'Fauteuil Nid' : 'Nest armchair' }}</text>
    <text class="d-pm-price" x="484" y="46">249 €</text>
    <!-- The turntable: its dots go round with the chair. -->
    <ellipse class="d-pm-disc d-pm-disc--side" cx="240" cy="290" rx="166" ry="45" />
    <ellipse class="d-pm-disc" cx="240" cy="279" rx="166" ry="45" />
    <circle v-for="(d, i) in dots" :key="i" class="d-pm-disc__dot" :cx="d[0]" :cy="d[1]" r="5" />
    <g class="d-pm-chair" :style="{ '--d-pm-fab': fabric }">
      <path v-for="(f, i) in chair" :key="i" :class="f.leg ? 'd-pm-leg' : 'd-pm-face'" :d="f.d" :style="f.leg ? undefined : { '--d-pm-shade': f.shade }" />
    </g>
    <g v-for="(c, i) in FINISHES" :key="c" :transform="`translate(${SWATCH_X[i]} 360)`">
      <circle class="d-pm-swatch__ring" :class="{ on: i === chosen }" r="30" />
      <circle class="d-pm-swatch" :class="{ pressed: i === 3 && is('pick') }" r="22" :fill="c" />
    </g>
  </svg>
  <!-- The turn of the wrist, drawn over the hand. -->
  <svg class="s-o d-pm-roll d-z3" viewBox="0 0 160 70" :style="at(628, 92, 160, 70, { show: is('turn', 'around') })">
    <path d="M18 58C40 8 120 8 142 58" /><path :d="is('around') ? 'M14 34l3 26 24-10' : 'M146 34l-3 26-24-10'" />
  </svg>
  <Hand class="d-z3" :size="220" :pinch="is('pick')" :x="hand[0]" :y="hand[1]" :turn="hand[2]" />
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { at, stopped } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import Hand from '../../stage/Hand.vue'

const { is, fr, beat } = useScene()

// Sage, mustard, blue, terracotta: the pinch is on the last one.
const FINISHES = ['#6f9c7b', '#e2a32f', '#4d6fb8', '#d5603e']
const SWATCH_X = [148, 214, 280, 346]
const chosen = computed(() => (is('pick', 'new') ? 3 : 0))
const fabric = computed(() => FINISHES[chosen.value]!)
const CUSHIONS: [number, number, string][] = [
  [52, 130, FINISHES[1]!], [126, 130, FINISHES[2]!], [52, 240, FINISHES[3]!], [126, 240, FINISHES[0]!], [52, 350, FINISHES[2]!], [126, 350, FINISHES[1]!],
]

// Where the hand is, and how far the wrist is rolled.
const hand = computed(() => (({ look: [620, 160, 0], turn: [624, 150, 42], around: [612, 150, -44], pick: [539, 318, 0], new: [604, 250, 0] }) as Record<string, [number, number, number]>)[beat.value]!)

// The turntable's angle, in degrees. Drawn frame by frame: a CSS transition between two outlines would squash the chair.
const ANGLE: Record<string, number> = { look: -28, turn: 58, around: -122, pick: -28, new: -12 }
const angle = ref(ANGLE[beat.value]!)
let frame = 0
watch(
  () => ANGLE[beat.value]!,
  (to) => {
    cancelAnimationFrame(frame)
    const from = angle.value
    if (stopped.value) return void (angle.value = to)
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 1200))
      angle.value = from + (to - from) * t * t * (3 - 2 * t)
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  },
)
onBeforeUnmount(() => cancelAnimationFrame(frame))

// The chair is a few convex blocks in space, x to its right, y up, z to its front, seen from a little above.
type P3 = [number, number, number]
type Block = P3[][]
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** An outline in x and y, pushed from `z0` to `z1`: its two ends and its sides. */
function extrude(outline: [number, number][], z0: number, z1: number): Block {
  const back: P3[] = outline.map(([x, y]) => [x, y, z0])
  const front: P3[] = outline.map(([x, y]) => [x, y, z1])
  return [back, front, ...outline.map((_, i): P3[] => {
    const j = (i + 1) % outline.length
    return [back[i]!, back[j]!, front[j]!, front[i]!]
  })]
}
/** A box from `x0, y0` to `x1, y1` with its two top corners rounded by `r`. */
function round(x0: number, x1: number, y0: number, y1: number, r: number): [number, number][] {
  const k = r * 0.3
  return [[x0, y0], [x1, y0], [x1, y1 - r], [x1 - k, y1 - k], [x1 - r, y1], [x0 + r, y1], [x0 + k, y1 - k], [x0, y1 - r]]
}
const BASE = extrude(round(-106, 106, 30, 72, 6), -88, 88)
const BACK = extrude(round(-110, 110, 72, 232, 62), -90, -52)
const LEFT = extrude(round(-112, -70, 72, 144, 20), -52, 92)
const RIGHT = extrude(round(70, 112, 72, 144, 20), -52, 92)
const SEAT = extrude(round(-70, 70, 72, 108, 12), -52, 94)
const LEGS: [number, number][] = [[-90, -72], [90, -72], [-90, 72], [90, 72]]

const LIFT = 0.34
const VIEW: P3 = [0, Math.sin(LIFT), Math.cos(LIFT)]
const LIGHT: P3 = [-0.45, 0.72, 0.53]
const SCALE = 0.86
const turned = ([x, y, z]: P3, a: number): P3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)]
const flat = ([x, y, z]: P3): [number, number] => [240 + x * SCALE, 280 + (z * Math.sin(LIFT) - y * Math.cos(LIFT)) * SCALE]
const line = (list: [number, number][], closed = true) => 'M' + list.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + (closed ? 'z' : '')

/** The faces of a block that look at us, with how much shade each takes. */
function faces(block: Block, a: number) {
  const all = block.map((f) => f.map((p) => turned(p, a)))
  const points = all.flat()
  const middle = points.reduce<P3>((m, p) => [m[0] + p[0] / points.length, m[1] + p[1] / points.length, m[2] + p[2] / points.length], [0, 0, 0])
  return all.flatMap((f) => {
    let n = cross(sub(f[1]!, f[0]!), sub(f[2]!, f[0]!))
    const length = Math.hypot(...n)
    const out = dot(n, sub(f[0]!, middle)) < 0 ? -1 : 1
    n = [(n[0] * out) / length, (n[1] * out) / length, (n[2] * out) / length]
    if (dot(n, VIEW) <= 0.001) return []
    return [{ leg: false, d: line(f.map(flat)), shade: `${Math.round(34 * (1 - Math.max(0, dot(n, LIGHT))))}%` }]
  })
}

const chair = computed(() => {
  const a = (angle.value * Math.PI) / 180
  const depth = ([x, z]: [number, number]) => turned([x, 0, z], a)[2]
  const legs = [...LEGS].sort((p, q) => depth(p) - depth(q)).map(([x, z]) => ({ leg: true, shade: '', d: line([flat(turned([x, 34, z], a)), flat(turned([x * 1.08, 4, z * 1.08], a))], false) }))
  // Far to near: the back stands behind a plane, the two arms and the seat side by side in front of it.
  const sides = [LEFT, SEAT, RIGHT]
  if (Math.sin(a) > 0) sides.reverse()
  const order = Math.cos(a) > 0 ? [BACK, ...sides] : [...sides, BACK]
  return [...legs, ...[BASE, ...order].flatMap((b) => faces(b, a))]
})
const dots = computed(() => [0, 1, 2, 3, 4, 5].map((i) => {
  const t = ((angle.value + i * 60) * Math.PI) / 180
  return [240 + Math.sin(t) * 148, 279 + Math.cos(t) * 39]
}))
</script>
