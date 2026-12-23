<!-- A planetarium: two hands moving apart dive into the solar system on the dome, a pinch opens a planet's card. -->
<template>
  <svg class="s-o d-pm-dome d-z1 d-scenery" viewBox="0 0 1000 520" :style="at(0, 0, 1000, 520)">
    <defs><clipPath :id="clip"><path :d="DOME" /></clipPath></defs>
    <path class="d-pm-dome__sky" :d="DOME" />
    <g :clip-path="`url(#${clip})`">
      <path class="d-pm-dome__ribs" d="M500 14C380 60 290 250 290 500M500 14C620 60 710 250 710 500M500 14C300 40 160 220 160 500M500 14C700 40 840 220 840 500M500 14V500" />
      <g class="d-pm-zoom" :style="zoom(1.3, 0.3)">
        <circle v-for="(s, i) in STARS" :key="i" class="d-pm-dome__star" :cx="s[0]" :cy="s[1]" :r="s[2]" />
      </g>
      <g class="d-pm-zoom" :style="zoom(SCALE, 1)">
        <ellipse v-for="p in PLANETS" :key="p.rx" class="d-pm-orbit" cx="500" cy="240" :rx="p.rx" :ry="p.rx * TILT" />
        <circle class="d-pm-sun" cx="500" cy="240" r="34" />
        <g v-for="p in PLANETS" :key="p.rx" :transform="`translate(${place(p)})`">
          <path v-if="p.ring" class="d-pm-ring d-pm-ring--back" :d="ring(p.r, 0)" />
          <circle :r="p.r" :fill="p.color" />
          <path v-if="p.bands" class="d-pm-bands" :d="`M${-p.r * 0.92} ${-p.r * 0.36}H${p.r * 0.92}M${-p.r * 0.98} ${p.r * 0.14}H${p.r * 0.98}M${-p.r * 0.8} ${p.r * 0.58}H${p.r * 0.8}`" :style="{ strokeWidth: p.r * 0.16 }" />
          <path v-if="p.ring" class="d-pm-ring" :d="ring(p.r, 1)" />
        </g>
      </g>
    </g>
    <path class="d-pm-dome__rim" :d="DOME" />
  </svg>
  <!-- What the hands are doing, for a still picture: apart. -->
  <svg class="s-o d-pm-apart d-z2" viewBox="0 0 440 40" :style="at(280, 376, 440, 40, { show: is('dive') })"><path d="M150 20H20M40 6L20 20l20 14M290 20h130M400 6l20 14-20 14" /></svg>
  <i class="s-o d-pm-mark d-z2" :style="at(505, 165, 140, 140, { show: picked, scale: picked ? 1 : 1.5 })" />
  <div class="s-o d-pm-card d-z2" :class="{ 'd-pm-card--in': picked }" :style="at(154, 136, 318, 192, { show: picked, scale: picked ? (is('read') ? 1.05 : 1) : 0.6 })">
    <b>{{ fr ? 'Saturne' : 'Saturn' }}</b>
    <span>{{ fr ? '9 fois la Terre' : '9 Earths wide' }}</span>
    <span>{{ fr ? 'Anneaux de glace' : 'Rings of ice' }}</span>
  </div>
  <svg class="s-o d-pm-seats d-z3 d-scenery" viewBox="0 0 800 90" :style="at(100, 430, 800, 90)">
    <circle v-for="x in [106, 332, 444, 670]" :key="x" :cx="x" cy="38" r="23" />
    <path v-for="i in 7" :key="i" :d="`M${(i - 1) * 113 + 14} 90V66a20 20 0 0 1 20-20h50a20 20 0 0 1 20 20v24z`" />
  </svg>
  <Hand class="d-z3" mirror :size="220" :x="apart ? 80 : 292" :y="apart ? 240 : 300" :show="!is('near', 'pick', 'read')" />
  <Hand class="d-z4" :size="220" :pinch="is('pick')" :x="right[0]" :y="right[1]" />
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import Hand from '../../stage/Hand.vue'

const { is, fr, beat } = useScene()
const clip = useId()
const DOME = 'M120 500V300C120 110 290 14 500 14s380 96 380 286v200z'
const TILT = 0.42
// From the sun outwards; `a` is where on its orbit, in degrees.
const PLANETS = [
  { rx: 62, a: 200, r: 6, color: '#cfc8bd' },
  { rx: 100, a: 50, r: 9, color: '#f6bd84' },
  { rx: 146, a: 204, r: 11, color: '#77c3ee' },
  { rx: 190, a: 290, r: 8, color: '#ff9a7c' },
  { rx: 240, a: 172, r: 22, color: '#e8b88c', bands: true },
  { rx: 296, a: -30, r: 17, color: '#f4d68c', ring: true },
]
type Planet = (typeof PLANETS)[number]
const spot = (p: Planet): [number, number] => [500 + p.rx * Math.cos((p.a * Math.PI) / 180), 240 + p.rx * TILT * Math.sin((p.a * Math.PI) / 180)]
const place = (p: Planet) => spot(p).map((v) => v.toFixed(1)).join(' ')
/** Half of a tilted ring: the back half passes behind the planet. */
const ring = (r: number, front: 0 | 1) => `M${-r * 1.9} ${r * 0.34}A${r * 1.9} ${r * 0.52} -10 0 ${front ? 0 : 1} ${r * 1.9} ${-r * 0.34}`

// The dive brings Saturn from its place to `TARGET`: translation and scale ease together, so it travels in a straight line.
const SCALE = 3.2
const TARGET = [576, 236]
const zoomed = computed(() => !is('sky'))
function zoom(scale: number, follow: number) {
  if (!zoomed.value) return { transform: 'translate(0px, 0px) scale(1)' }
  const [x, y] = spot(PLANETS[5]!)
  // The stars only follow from the middle, and less: they are far.
  const [tx, ty] = follow === 1 ? [TARGET[0]! - scale * x, TARGET[1]! - scale * y] : [500 * (1 - scale), 240 * (1 - scale)]
  return { transform: `translate(${tx}px, ${ty}px) scale(${scale})` }
}
const apart = computed(() => !is('sky'))
const picked = computed(() => is('pick', 'read'))
const right = computed<[number, number]>(() => (({ sky: [488, 300], dive: [700, 236], near: [640, 262], pick: [553, 187], read: [650, 250] }) as Record<string, [number, number]>)[beat.value]!)
const STARS: [number, number, number][] = [
  [190, 180, 2.5], [236, 108, 2], [300, 66, 3], [352, 140, 1.8], [422, 52, 2], [560, 74, 2.8], [640, 46, 1.8], [712, 100, 2.4], [786, 150, 2], [834, 260, 2.8],
  [160, 318, 2], [214, 396, 2.6], [292, 448, 1.8], [386, 392, 2], [452, 426, 2.6], [604, 410, 2], [690, 438, 2.8], [770, 372, 1.8], [846, 420, 2.2], [262, 244, 1.6], [742, 214, 1.6], [520, 126, 1.6],
]
</script>
