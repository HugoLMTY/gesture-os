<!-- 14:00, at the planetarium. Two hands, followed by a camera, stretch the sky: the solar system opens on the dome.
     One hand pinches Saturn, brings it close, turns it, lets it go, and the two hands close the sky again. -->
<template>
  <!-- The dome: a dark room, whatever the page's theme -->
  <svg class="s-o d-jpl-dome d-z1 d-scenery" viewBox="0 0 1000 520" :style="at(0, 0, 1000, 520)">
    <path class="d-jpl-sky" :d="DOME" />
    <path class="d-jpl-ribs" d="M500 10C360 60 250 260 250 510M500 10C640 60 750 260 750 510M500 10C250 40 110 250 110 510M500 10C750 40 890 250 890 510M500 10V70M90 168C260 118 740 118 910 168" />
    <g class="d-jpl-stars" :style="{ transform: `translate(500px, 235px) scale(${1 + (k - COMPACT) * 0.34}) translate(-500px, -235px)` }">
      <circle v-for="(s, i) in STARS" :key="i" :cx="s[0]" :cy="s[1]" :r="s[2]" :class="{ twinkle: i % 3 === 0 }" :style="{ animationDelay: `${-i * 0.37}s` }" />
    </g>
    <path class="d-jpl-rim" :d="DOME" />
    <path class="d-jpl-lamps" :d="DOME" />
  </svg>

  <!-- The solar system, projected on it -->
  <svg class="s-o d-jpl-system d-z2" :class="{ 'd-jpl-system--away': close }" viewBox="0 0 1000 520" :style="at(0, 0, 1000, 520)">
    <g class="d-jpl-move d-jpl-orbits" :style="{ transform: `translate(500px, 235px) scale(${k})` }">
      <ellipse v-for="p in ALL" :key="p.rx" :rx="p.rx" :ry="p.rx * TILT" :class="{ on: p.ring && (is('reach', 'pinch', 'back') || close) }" />
    </g>

    <g class="d-jpl-move d-jpl-far" :style="{ transform: `translate(500px, 235px) scale(${size})` }">
      <circle class="d-jpl-corona" r="40" />
      <circle class="d-jpl-sun" r="26" />
    </g>

    <g v-for="(p, i) in PLANETS" :key="p.rx" class="d-jpl-move d-jpl-far" :style="{ transform: `translate(${spot(p, k)[0]}px, ${spot(p, k)[1]}px)` }">
      <g class="d-jpl-sway" :style="sway(p, i)">
        <g class="d-jpl-move" :style="{ transform: `scale(${size})` }">
          <circle :r="p.r" :class="`d-jpl-${p.id}`" />
          <path v-if="p.id === 'jupiter'" class="d-jpl-jbands" d="M-19 -8H19M-21 3H21M-15 13H15" />
          <ellipse v-if="p.id === 'jupiter'" class="d-jpl-eye" cx="7" cy="9" rx="5" ry="3" />
          <path v-if="p.id === 'earth'" class="d-jpl-land" d="M-6 -6q6 -3 7 2t-5 4zM2 3q5 -2 6 1t-4 5z" />
          <g v-if="p.id === 'earth'" class="d-jpl-moon"><circle cx="19" r="3" /></g>
        </g>
        <text class="d-jpl-name" :class="{ on: named }" :y="p.r + 19">{{ fr ? p.fr : p.en }}</text>
      </g>
    </g>

    <!-- The path Saturn takes back -->
    <path class="d-jpl-return" :class="{ on: is('back') }" d="M612 222Q690 150 743 191" />

    <!-- Saturn: the one that is pinched -->
    <g class="d-jpl-move d-jpl-saturn" :style="{ transform: saturn }">
      <text class="d-jpl-name" :class="{ on: named && !close }" :y="is('reach', 'pinch') ? -52 : -26">{{ fr ? 'Saturne' : 'Saturn' }}</text>
      <circle class="d-jpl-hover" :class="{ on: is('reach') }" r="44" />
      <g class="d-jpl-move" :style="{ transform: `rotate(${is('turn') ? -24 : -10}deg)` }">
        <g class="d-jpl-move d-jpl-rings d-jpl-rings--back" :style="ringStyle">
          <path class="d-jpl-ring-a" d="M-33 0A33 9.5 0 0 1 33 0" />
          <path class="d-jpl-ring-b" d="M-25 0A25 7 0 0 1 25 0" />
        </g>
        <circle class="d-jpl-globe" r="17" />
        <g :clip-path="`url(#${clip})`">
          <path class="d-jpl-band" d="M-20 -8H20M-20 1H20" />
          <path class="d-jpl-band d-jpl-band--dark" d="M-20 10H20" />
          <!-- What shows that the globe turns -->
          <g class="d-jpl-move" :style="{ transform: `translate(${is('turn') ? -21 : 0}px, 0px)` }">
            <ellipse class="d-jpl-storm" cx="6" cy="-3.5" rx="4" ry="2" />
            <ellipse class="d-jpl-storm" cx="24" cy="5.5" rx="3" ry="1.6" />
            <ellipse class="d-jpl-storm" cx="35" cy="-6" rx="2.6" ry="1.4" />
          </g>
          <path class="d-jpl-night" d="M4 -17A17 17 0 0 1 4 17A26 26 0 0 0 4 -17Z" />
        </g>
        <g class="d-jpl-move d-jpl-rings" :style="ringStyle">
          <path class="d-jpl-ring-a" d="M-33 0A33 9.5 0 0 0 33 0" />
          <path class="d-jpl-ring-b" d="M-25 0A25 7 0 0 0 25 0" />
        </g>
      </g>
      <defs><clipPath :id="clip"><circle r="17" /></clipPath></defs>
    </g>
  </svg>

  <!-- The title of what is seen -->
  <div class="s-o d-jpl-title d-z2" :style="at(350, is('near', 'turn') ? 26 : 40, 300, 30, { show: !close })">
    <span><Transition name="d-jpl-swap"><b :key="named ? 1 : 0">{{ named ? (fr ? '8 planètes' : '8 planets') : fr ? 'Le système solaire' : 'The solar system' }}</b></Transition></span>
  </div>

  <!-- Saturn's card -->
  <div class="s-o d-jpl-card d-z2" :class="{ 'd-jpl-card--in': close }" :style="at(close ? 148 : 188, 108, 266, 224, { show: close, scale: close ? 1 : 0.7 })">
    <h4>{{ fr ? 'Saturne' : 'Saturn' }}</h4>
    <p><CircleDashed /><span>{{ fr ? 'Anneaux de glace et de roche' : 'Rings of ice and rock' }}</span></p>
    <p><Sun /><span>{{ fr ? '1,4 milliard de km du Soleil' : '1.4 billion km from the Sun' }}</span></p>
    <p class="d-jpl-card__more" :class="{ on: is('turn') }"><RotateCw /><span>{{ fr ? 'Un jour : moins de 11 h' : 'One day: under 11 h' }}</span></p>
  </div>

  <!-- How far apart the hands are: a stretched line from one pinch to the other -->
  <svg class="s-o d-jpl-band-svg d-z3" viewBox="0 0 1000 520" :style="at(0, 0, 1000, 520, { show: both })">
    <path class="d-jpl-stretch" v-bind="stretch" />
  </svg>
  <div class="s-o d-jpl-gauge d-z3" :style="at(444, gaugeY, 112, 34, { show: both })">
    <MoveHorizontal /><b>{{ CM[beat] ?? 86 }} cm</b>
  </div>

  <!-- The trail of the drag -->
  <svg class="s-o d-jpl-trail d-z3" :class="{ on: is('turn') }" viewBox="0 0 1000 520" :style="at(0, 0, 1000, 520)">
    <path pathLength="1" d="M690 282Q620 380 512 344" />
    <path class="d-jpl-trail__head" d="M536 340L512 344L522 366" />
  </svg>

  <!-- Where a pinch takes hold -->
  <div class="s-o d-jpl-pinch d-z3" :class="{ 'd-jpl-pinch--got': both }" :style="at(left[0], left[1], 0, 0, { show: both })"><i /><span /></div>
  <div class="s-o d-jpl-pinch d-z3" :class="{ 'd-jpl-pinch--got': both || holding }" :style="at(right[0], right[1], 0, 0, { show: both || holding })"><i /><span /></div>
  <!-- Where Saturn lands again -->
  <div class="s-o d-jpl-land-ring d-z2" :class="{ on: is('back') }" :style="at(743, 191, 0, 0)"><i /><i /></div>

  <!-- Lou's two hands -->
  <Hand class="d-jpl-hand d-z3" mirror :size="SIZE" :x="left[0] - 135" :y="left[1] - 59" :pinch="both" />
  <Hand class="d-jpl-hand d-jpl-hand--b d-z3" :size="SIZE" :x="right[0] - 55" :y="right[1] - 59" :pinch="both || holding" />

  <!-- The room: seats and heads, and the camera that follows the hands -->
  <svg class="s-o d-jpl-seats d-z4 d-scenery" viewBox="0 0 1000 80" :style="at(0, 448, 1000, 80)">
    <g v-for="(x, i) in SEATS" :key="x" :transform="`translate(${x} 0)`">
      <circle v-if="i !== 2 && i !== 5" class="d-jpl-head" cx="46" :cy="i % 2 ? 30 : 34" r="19" />
      <path class="d-jpl-seat" d="M6 80V62a18 18 0 0 1 18-18h44a18 18 0 0 1 18 18v18z" />
    </g>
  </svg>
  <div class="s-o d-jpl-cam d-z4 d-scenery" :style="at(424, 478, 152, 32)">
    <i /><span :class="{ on: !is('sky') }">{{ fr ? '2 mains' : '2 hands' }}</span>
  </div>
</template>

<script lang="ts">
export const score = {
  beats: ['sky', 'grip', 'spread', 'dive', 'reach', 'pinch', 'near', 'turn', 'back', 'close'],
  rest: 'turn',
  pace: 950,
  close: true,
}
</script>

<script setup lang="ts">
import { computed, useId } from 'vue'
import { CircleDashed, MoveHorizontal, RotateCw, Sun } from '@lucide/vue'
import { at } from '../../stage/beats'
import Hand from '../../stage/Hand.vue'
import { useScene } from '../../stage/scene'

const { is, span, beat, fr } = useScene()
const clip = useId()

const DOME = 'M24 512V300C24 128 237 10 500 10s476 118 476 290v212z'
const TILT = 0.45
/** From the Sun outwards; `a` is where on its orbit, in degrees. Sizes are not to scale. */
const PLANETS = [
  { id: 'mercury', fr: 'Mercure', en: 'Mercury', rx: 64, a: 160, r: 6 },
  { id: 'venus', fr: 'Vénus', en: 'Venus', rx: 96, a: 36, r: 9 },
  { id: 'earth', fr: 'Terre', en: 'Earth', rx: 132, a: 222, r: 10 },
  { id: 'mars', fr: 'Mars', en: 'Mars', rx: 170, a: 303, r: 8 },
  { id: 'jupiter', fr: 'Jupiter', en: 'Jupiter', rx: 216, a: 128, r: 23 },
  { id: 'uranus', fr: 'Uranus', en: 'Uranus', rx: 308, a: 192, r: 13 },
  { id: 'neptune', fr: 'Neptune', en: 'Neptune', rx: 346, a: 256, r: 13 },
]
type Planet = (typeof PLANETS)[number]
const SATURN = { rx: 264, a: -23, ring: true }
const ALL = [...PLANETS.map((p) => ({ rx: p.rx, ring: false })), SATURN].sort((a, b) => a.rx - b.rx)
const rad = (a: number) => (a * Math.PI) / 180
const spot = (p: { rx: number; a: number }, k: number): [number, number] => [500 + p.rx * k * Math.cos(rad(p.a)), 235 + p.rx * k * TILT * Math.sin(rad(p.a))]

// ---- how far the sky is open
const COMPACT = 0.46
const k = computed(() => (is('sky', 'grip', 'close') ? COMPACT : is('spread') ? 0.72 : 1))
const size = computed(() => (is('sky', 'grip', 'close') ? 0.64 : is('spread') ? 0.85 : 1))
const named = computed(() => span('dive', 'back'))
const close = computed(() => is('near', 'turn'))

/** A planet drifts a few degrees along its orbit, to and fro. */
const sway = (p: Planet, i: number) => ({
  '--dx': `${(-p.rx * k.value * Math.sin(rad(p.a)) * 0.06).toFixed(1)}px`,
  '--dy': `${(p.rx * k.value * TILT * Math.cos(rad(p.a)) * 0.06).toFixed(1)}px`,
  animationDuration: `${3.2 + i * 0.45}s`,
  animationDelay: `${-i * 1.3}s`,
})

const saturn = computed(() => {
  if (close.value) return `translate(612px, 222px) scale(${is('turn') ? 5.1 : 4.8})`
  const [x, y] = spot(SATURN, k.value)
  return `translate(${x}px, ${y}px) scale(${is('pinch') ? 1.25 : size.value})`
})
// Turned, the rings are seen from higher.
const ringStyle = computed(() => ({ transform: `scale(1, ${is('turn') ? 1.55 : 1})` }))

// ---- the hands: where each pinch is (thumb and index meet)
const SIZE = 190
const PINCH: Record<string, [number, number, number, number]> = {
  sky: [410, 394, 590, 394],
  grip: [410, 344, 590, 344],
  spread: [336, 352, 664, 352],
  dive: [270, 352, 730, 352],
  reach: [240, 384, 764, 216],
  pinch: [240, 384, 752, 200],
  near: [240, 384, 690, 282],
  turn: [240, 384, 512, 344],
  back: [268, 370, 732, 350],
  close: [410, 344, 590, 344],
}
const left = computed<[number, number]>(() => [PINCH[beat.value]![0], PINCH[beat.value]![1]])
const right = computed<[number, number]>(() => [PINCH[beat.value]![2], PINCH[beat.value]![3]])
/** Both hands hold the sky. */
const both = computed(() => is('grip', 'spread', 'dive', 'close'))
/** One hand holds Saturn. */
const holding = computed(() => is('pinch', 'near', 'turn'))

const CM: Record<string, number> = { grip: 24, spread: 52, dive: 86, close: 24 }
const SAG: Record<string, number> = { grip: 54, spread: 70, dive: 84, close: 54 }
/** The stretched line, also set as CSS so that it moves from one beat to the next; its last shape stays while it fades. */
const shape = computed(() => {
  const [lx, ly, rx, ry] = PINCH[both.value ? beat.value : 'dive']!
  const sag = SAG[beat.value] ?? 84
  return { path: `M${lx} ${ly}Q500 ${ly + sag * 2} ${rx} ${ry}`, low: ly + sag }
})
const stretch = computed(() => ({ d: shape.value.path, style: { d: `path('${shape.value.path}')` } }))
const gaugeY = computed(() => shape.value.low - 17)

const SEATS = [8, 124, 240, 320, 598, 690, 790, 900]
const STARS: [number, number, number][] = [
  [152, 212, 2.2], [196, 128, 1.6], [254, 92, 2.6], [318, 58, 1.6], [386, 96, 1.3], [446, 76, 2], [566, 62, 1.5], [622, 104, 2.4], [690, 76, 1.5], [748, 118, 2],
  [818, 148, 1.6], [868, 232, 2.4], [916, 318, 1.6], [90, 304, 1.8], [128, 380, 2.4], [186, 426, 1.4], [300, 414, 2], [372, 446, 1.4], [462, 368, 1.6], [640, 420, 2.2],
  [712, 392, 1.4], [842, 414, 2], [894, 390, 1.5], [284, 184, 1.4], [716, 268, 1.6], [504, 132, 1.3], [356, 250, 1.2], [642, 292, 1.3], [62, 440, 1.5], [938, 432, 2],
]
</script>
