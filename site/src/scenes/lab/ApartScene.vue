<!-- Teardown on the big screen of the lab. Two bare hands pull the pair apart, the tablet on the bench takes the parts
     down, then one hand turns it until the hollow of an arm faces us. The clock says it is still yesterday. -->
<template>
  <!-- What is left of the night, on each side of the bench. -->
  <svg class="s-o l-apart-lamp d-z1 d-scenery" :style="at(8, 150, 150, 290)" viewBox="0 0 150 290">
    <defs>
      <linearGradient id="l-apart-light" x1="0.6" y1="0" x2="0.6" y2="1">
        <stop offset="0" stop-color="#ffc66b" stop-opacity="0.26" />
        <stop offset="1" stop-color="#ffc66b" stop-opacity="0.02" />
      </linearGradient>
    </defs>
    <path class="cone" style="fill: url(#l-apart-light)" d="M62 46 84 62 150 282 40 282Z" />
    <path class="rod" d="M42 280V170L22 90 74 46" />
    <path class="head" d="M64 24c22-6 44 16 40 42L84 62 62 44Z" />
    <rect class="base" x="14" y="272" width="58" height="14" rx="7" />
  </svg>
  <div class="s-o l-apart-mug d-z3 d-scenery" :style="at(52, 368, 66, 70)">
    <svg viewBox="0 0 66 70">
      <path class="handle" d="M48 24c18-2 18 26-2 24" />
      <path class="cup" d="M4 10h46v46c0 8-6 12-12 12H16c-6 0-12-4-12-12z" />
      <ellipse class="coffee" cx="27" cy="11" rx="23" ry="4" />
    </svg>
  </div>
  <div class="s-o l-apart-iron d-z2 d-scenery" :style="at(880, 342, 108, 92)">
    <svg viewBox="0 0 108 92">
      <path class="smoke" d="M20 34c-9-9 7-14 0-27" />
      <path class="tip" d="M22 40l20 12" />
      <path class="grip" d="M42 52l40 23" />
      <path class="stand" d="M28 88h68M46 88l12-26M80 88l-6-16" />
    </svg>
  </div>

  <!-- The clock on the wall, which has not turned the page. -->
  <div class="s-o l-apart-clock d-z1" :style="at(734, 30, 122, 82)">
    <b>31<i>:</i>30</b>
    <span>{{ fr ? 'toujours hier' : 'still yesterday' }}</span>
  </div>

  <div class="s-o l-apart-stand d-z2 d-scenery" :style="at(368, 410, 120, 26)" />
  <div class="s-o l-apart-bench d-z2 d-scenery" :style="at(-200, 434, 1400, 110)" />

  <div class="s-o l-apart-note d-z3 d-scenery" :style="at(14, 450, 136, 30, { turn: -3 })">{{ fr ? 'Café d’hier' : 'Yesterday’s coffee' }}</div>

  <!-- What the bare hands did not need. -->
  <i class="s-o l-apart-mat d-z2 d-scenery" :style="at(170, 450, 520, 90)" />
  <svg class="s-o l-apart-driver d-z3 d-scenery" :style="at(214, 462, 150, 26, { turn: -4 })" viewBox="0 0 150 26">
    <path class="shaft" d="M62 13h78l8-3v6l-8-3" />
    <rect x="4" y="3" width="60" height="20" rx="8" />
  </svg>
  <div class="s-o l-apart-unused d-z3 d-scenery" :style="at(376, 463, 150, 24, { turn: 2 })">{{ fr ? 'N’a pas servi' : 'Never needed' }}</div>
  <svg class="s-o l-apart-spare d-z3 d-scenery" :style="at(596, 462, 70, 30)" viewBox="0 0 70 30">
    <path d="M8 8l16 10M40 22l18-6" /><circle cx="7" cy="7" r="4" /><circle cx="60" cy="15" r="4" />
  </svg>

  <!-- The big screen. -->
  <AppWindow class="s-o d-z2" :style="at(...BOX)" :project="fr ? 'Lunettes' : 'Glasses'" :view="2" :dock="['views', 'apart', 'holders', 'xray', 'wires']" :active="exploding ? 'apart' : 'views'">
    <Set v-model:marks="marks" :build="apart" :beat="beat" />
  </AppWindow>
  <i class="s-o l-apart-lens d-z2" :class="{ on: !is('whole') }" :style="at(422, 4, 13, 13)" />

  <!-- How far apart: a dimension between the two hands. -->
  <div class="s-o l-apart-cote d-z2" :style="at(428 - reach, 80, reach * 2, 122, { show: span('pinch', 'screw') || is('back') })">
    <i class="l-apart-cote__line" />
    <i class="l-apart-cote__drop" /><i class="l-apart-cote__drop l-apart-cote__drop--end" />
    <b>{{ fr ? 'Éclaté' : 'Exploded' }}<em>{{ percent }} %</em></b>
  </div>

  <!-- The turn: an arc that fills as the hand goes. -->
  <div class="s-o l-apart-arc d-z2" :class="{ on: is('turn') }" :style="at(268, 274, 320, 66, { show: is('turn') })">
    <svg viewBox="0 0 320 66">
      <path class="rail" d="M296 10C300 62 20 62 24 10" />
      <path class="fill" d="M296 10C300 62 20 62 24 10" pathLength="100" />
      <path class="head" d="M12 22 24 8 37 21" />
    </svg>
    <b>−54°</b>
  </div>

  <!-- A leader line from each label to its part. -->
  <svg class="s-o l-apart-leads l-live d-z2" :style="at(0, 0, 1000, 520)" viewBox="0 0 1000 520">
    <g v-for="l in labels" :key="l.key" :class="{ on: l.on }">
      <line :x1="l.from[0]" :y1="l.from[1]" :x2="l.to[0]" :y2="l.to[1]" />
      <circle :cx="l.to[0]" :cy="l.to[1]" r="4.5" />
    </g>
    <g class="l-apart-dim" :class="{ on: is('look') }">
      <path :d="dim.path" />
    </g>
  </svg>
  <div v-for="l in labels" :key="l.key" class="s-o d-z2" :style="at(l.x, l.y, l.w, 30, { show: l.on })">
    <div class="l-apart-tag" :class="{ on: l.on, hot: l.hot }">{{ l.text }}</div>
  </div>
  <div class="s-o l-apart-mm l-live d-z2" :style="at(dim.x - 34, dim.y + 6, 68, 24, { show: is('look') })">62 mm</div>

  <!-- The echo of each hand in the view. -->
  <div class="s-o l-apart-trail d-z2" :class="{ on: is('turn') }" :style="at(330, 204, 250, 20, { show: is('turn') })"><i /></div>
  <div v-for="(e, k) in echoes" :key="k" class="s-o l-apart-echo d-z2" :class="{ pinch: e.pinch, ring: e.ring }" :style="at(e.x, e.y, 0, 0, { show: e.show })">
    <i class="l-apart-echo__halo" />
    <i class="l-apart-echo__dot" />
    <i class="l-apart-echo__ring" />
    <i class="l-apart-echo__ripple" />
  </div>

  <!-- From the screen to the tablet: each kind of part is written down. -->
  <i class="s-o s-glow l-apart-edge d-z2" :style="at(712, 232, 6, 110, { show: span('lens', 'screw') })" />
  <i class="s-o s-glow l-apart-edge d-z3" :style="at(723, 232, 6, 110, { show: span('lens', 'screw') })" />

  <!-- The tablet on the bench. -->
  <div class="s-o d-tablet l-apart-tablet d-z3" :style="at(730, 182, 128, 250)">
    <header>
      <span class="l-apart-count"><b :key="count">{{ count }}</b></span>
      <em>{{ count > 1 ? (fr ? 'pièces' : 'parts') : fr ? 'pièce' : 'part' }}</em>
    </header>
    <ul>
      <li v-for="(r, i) in rows" :key="i" :class="{ on: r.done, new: r.fresh }">
        <span><Check aria-hidden="true" /></span>{{ r.name }}<em>×{{ r.n }}</em>
      </li>
    </ul>
    <p :class="{ on: is('look') }">{{ fr ? 'Creux : 62 mm' : 'Hollow: 62 mm' }}</p>
  </div>
  <template v-for="(f, i) in flights" :key="i">
    <div class="s-o l-apart-fly d-z3" :style="f.style"><i :class="{ on: f.now }" /></div>
    <i class="s-o s-wave l-apart-wave d-z3" :class="{ on: f.now }" :style="at(728, 258 + i * 33, 0, 0)" />
  </template>

  <!-- Two bare hands, seen by the camera. -->
  <Hand class="d-z4" :x="left.x" :y="left.y" :pinch="left.pinch" :size="HAND" mirror :turn="left.turn" :show="left.show" />
  <Hand class="d-z4" :x="right.x" :y="right.y" :pinch="right.pinch" :size="HAND" :turn="right.turn" :show="right.show" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Check } from '@lucide/vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import Hand from '../../stage/Hand.vue'
import AppWindow from './AppWindow.vue'
import { useMarks } from './marks'
import { apart } from './sets/apart'
import Set from './three/Set.vue'

const { is, span, beat, fr } = useScene()
const BOX: [number, number, number, number] = [148, 18, 560, 390]
const HAND = 176
const { marks, spot } = useMarks(BOX)

// Half the distance between the two pinches, and the matching share of the exploded view.
const REACH: Record<string, number> = { whole: 138, pinch: 138, lens: 162, arm: 184, screw: 204, one: 204, turn: 204, look: 204, back: 138 }
const PERCENT: Record<string, number> = { lens: 33, arm: 66, screw: 100 }
const reach = computed(() => REACH[beat.value]!)
const percent = computed(() => PERCENT[beat.value] ?? 0)
const exploding = computed(() => span('lens', 'screw'))

/** A hand is placed by the point it pinches with, which shows above it in the view. */
const hand = (px: number, py: number, mirrored: boolean) => ({ x: px - HAND * (mirrored ? 0.71 : 0.29), y: py - HAND * 0.31 })
const two = computed(() => span('pinch', 'screw') || is('back'))
const left = computed(() => {
  const gone = span('one', 'look')
  const [px, py] = gone ? [150, 500] : is('whole') ? [278, 368] : [428 - reach.value, 330]
  return { ...hand(px, py, true), pinch: two.value, show: !gone, turn: gone ? -24 : is('whole') ? 10 : 0 }
})
const right = computed(() => {
  const P: Record<string, [number, number]> = { whole: [578, 368], one: [566, 334], turn: [352, 338], look: [604, 352] }
  const [px, py] = P[beat.value] ?? [428 + reach.value, 330]
  return { ...hand(px, py, false), pinch: !is('whole', 'look'), show: true, turn: is('turn') ? -14 : is('look') ? 12 : is('whole') ? -10 : 0 }
})
const echoes = computed(() => {
  const P: Record<string, [number, number]> = { one: [578, 214], turn: [330, 214] }
  const one = P[beat.value]
  return [
    { x: 428 - reach.value, y: 202, show: two.value, pinch: two.value, ring: is('pinch') },
    { x: one?.[0] ?? 428 + reach.value, y: one?.[1] ?? 202, show: !is('whole', 'look'), pinch: !is('whole', 'look'), ring: is('pinch', 'one') },
  ]
})

const t = (en: string, french: string) => (fr.value ? french : en)
const labels = computed(() => {
  const label = (key: string, text: string, x: number, y: number, w: number, on: boolean, part: string, side: 'left' | 'right' | 'top' | 'bottom', hot = false) => ({
    key, text, x, y, w, on, hot,
    from: [side === 'left' ? x : side === 'right' ? x + w : x + w / 2, side === 'top' ? y : side === 'bottom' ? y + 30 : y + 15] as [number, number],
    to: spot(part),
  })
  const price = t('€4.90 at the petrol station', '4,90 € à la station-service')
  return [
    label('front', price, 318, 308, 220, span('lens', 'one'), 'front', 'top', is('lens')),
    label('lens', t('Lens ×2', 'Verre ×2'), 588, 242, 100, span('lens', 'one'), 'lens', 'top', is('lens')),
    label('arm', t('Arm ×2', 'Branche ×2'), 164, 106, 112, span('arm', 'one'), 'arm', 'bottom', is('arm')),
    label('screw', t('Screws: gone by noon', 'Vis : perdues avant midi'), 318, 104, 204, is('screw', 'one'), 'screw', 'right', true),
    label('slot', t('There’s room in there', 'Il y a de la place, là'), 430, 108, 240, is('look'), 'slot', 'bottom', true),
  ]
})
// The dimension under the hollow.
const dim = computed(() => {
  const [ax, ay] = spot('near')
  const [bx, by] = spot('far')
  return { path: `M${ax} ${ay + 8}v26M${bx} ${by + 8}v26M${ax} ${ay + 26}L${bx} ${by + 26}`, x: (ax + bx) / 2, y: (ay + by) / 2 + 28 }
})

const count = computed(() => (is('lens') ? 3 : is('arm') ? 5 : span('screw', 'look') ? 7 : 1))
const rows = computed(() => [
  { name: t('Front', 'Face'), n: 1, done: span('lens', 'look'), fresh: is('lens') },
  { name: t('Lens', 'Verre'), n: 2, done: span('lens', 'look'), fresh: is('lens') },
  { name: t('Arm', 'Branche'), n: 2, done: span('arm', 'look'), fresh: is('arm') },
  { name: t('Screw', 'Vis'), n: 2, done: span('screw', 'look'), fresh: is('screw') },
])
// One copy for each pull: it waits on its part, then goes to its line.
const flights = computed(() =>
  [['lens', 'lens'], ['arm', 'arm'], ['screw', 'screw']].map(([name, part], i) => {
    const now = is(name!)
    const there = span(name!, 'look')
    const [x, y] = there ? [748, 258 + i * 33] : spot(part!)
    return { now, style: at(x, y, 0, 0, { show: now }) }
  }),
)
</script>
