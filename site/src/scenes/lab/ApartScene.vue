<!-- A phone scans the real pair on the table and sends it to Teardown on the big screen of the lab. Two bare hands pinch
     the model and pull it apart, then one hand turns it until the hollow of an arm faces us. -->
<template>
  <div class="s-o l-apart-stand d-z2 d-scenery" :style="at(aside ? 590 : 440, 458, 120, 26)" />
  <div class="s-o l-apart-bench d-z2 d-scenery" :style="at(-200, 482, 1400, 70)" />

  <!-- The real pair on the table, in the light of the scan. -->
  <div class="s-o l-apart-pool d-z2" :style="at(150, 442, 300, 58, { show: aside })" />
  <Set class="l-apart-real d-z2" :style="at(140, 318, 320, 190, { show: aside })" :build="table" beat="" picture />

  <!-- The big screen: aside and empty while the phone works, then in the middle. -->
  <AppWindow class="s-o l-apart-app d-z2" :style="screen" :project="fr ? 'Lunettes' : 'Glasses'" :view="2" :dock="['views', 'apart', 'xray']" :active="exploding ? 'apart' : 'views'">
    <Set v-model:marks="marks" :build="apart" :beat="beat" />
    <GlassesDrawing class="l-apart-ghost" :class="{ on: is('scan', 'sweep') }" />
  </AppWindow>

  <!-- How far apart: a gauge between the two hands. -->
  <div class="s-o l-apart-cote d-z2" :style="at(500 - reach, COTE, reach * 2, ECHO - COTE - 20, { show: two })">
    <i class="l-apart-cote__line" />
    <i class="l-apart-cote__drop" /><i class="l-apart-cote__drop l-apart-cote__drop--end" />
    <b>{{ fr ? 'Éclaté' : 'Exploded' }}<em>{{ percent }} %</em></b>
  </div>

  <!-- The hollow, named once: a line from the label to the arm. -->
  <svg class="s-o l-apart-lead l-live d-z2" :style="at(0, 0, 1000, 520)" viewBox="0 0 1000 520">
    <g :class="{ on: is('look') }">
      <line x1="500" :y1="TAG + 34" :x2="slot[0]" :y2="slot[1]" />
      <circle :cx="slot[0]" :cy="slot[1]" r="5" />
    </g>
  </svg>
  <div class="s-o d-z2" :style="at(372, TAG, 256, 34, { show: is('look') })">
    <div class="l-apart-tag" :class="{ on: is('look') }">{{ fr ? 'Il y a de la place, là' : 'There’s room in there' }}</div>
  </div>

  <!-- The phone, held over the pair: it goes round it, then sends what it has seen. -->
  <div class="s-o l-apart-beam d-z3" :class="{ on: is('scan', 'sweep') }" :style="at(phone.x - 30, phone.y + 120, 280, 480 - phone.y - 120, { show: is('scan', 'sweep') })">
    <i />
  </div>
  <div class="s-o d-z3" :style="at(phone.x, phone.y, 220, 132, { turn: phone.turn, show: aside })">
    <div class="d-phone l-apart-phone">
      <GlassesDrawing class="l-apart-seen" :class="{ round: !is('scan') }" :dots="is('scan') ? 9 : 20" />
      <i v-for="c in 4" :key="c" class="l-apart-corner" />
      <i class="l-apart-line" :class="{ on: is('scan', 'sweep') }" />
      <b>Scan</b>
    </div>
  </div>

  <!-- From the phone to the screen: both edges light up, and the scan crosses over. -->
  <div class="s-o s-glow l-apart-from d-z3" :style="at(phone.x + 224, phone.y + 16, 6, 100, { turn: phone.turn, show: is('sent') })" />
  <div class="s-o s-wave d-z3" :class="{ on: is('sent') }" :style="at(phone.x + 228, phone.y + 66, 0, 0)" />
  <div class="s-o s-glow l-apart-to d-z3" :class="{ on: is('sent') }" :style="at(449, 260, 6, 150, { show: is('sent') })" />
  <div class="s-o s-wave l-apart-land d-z3" :class="{ on: is('sent') }" :style="at(452, 335, 0, 0)" />
  <div class="s-o s-carry l-apart-card d-z3" :class="{ on: is('sent') }" :style="at(is('scan', 'sweep') ? phone.x + 45 : 575, is('scan', 'sweep') ? phone.y + 24 : 282, 140, 86, { show: is('sent') })">
    <GlassesDrawing />
  </div>

  <!-- The echo of each hand in the view. -->
  <div class="s-o l-apart-trail d-z2" :class="{ on: is('turn') }" :style="at(400, ECHO - 10, 252, 20, { show: is('turn') })"><i /></div>
  <div v-for="(e, k) in echoes" :key="k" class="s-o l-apart-echo d-z2" :class="{ pinch: e.pinch, ring: e.ring }" :style="at(e.x, ECHO, 0, 0, { show: e.show })">
    <i class="l-apart-echo__halo" />
    <i class="l-apart-echo__dot" />
    <i class="l-apart-echo__ring" />
    <i class="l-apart-echo__ripple" />
  </div>

  <!-- Two bare hands, seen by the camera. -->
  <Hand class="d-z4" :x="left.x" :y="left.y" :pinch="left.pinch" :size="HAND" mirror :turn="left.turn" :show="left.show" />
  <Hand class="d-z4" :x="right.x" :y="right.y" :pinch="right.pinch" :size="HAND" :turn="right.turn" :show="right.show" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import Hand from '../../stage/Hand.vue'
import AppWindow from './AppWindow.vue'
import GlassesDrawing from './sets/apartDrawing.vue'
import { useMarks } from './marks'
import { apart, table } from './sets/apart'
import Set from './three/Set.vue'

const { is, span, beat, fr } = useScene()
const BOX: [number, number, number, number] = [160, 22, 680, 436]
// Heights of the gauge, of the points in the view and of the label.
const COTE = 96
const ECHO = 226
const TAG = 108
const HAND = 176
const { marks, spot } = useMarks(BOX)

// While the phone works, the screen stands aside, smaller, on the same table.
const aside = computed(() => span('scan', 'sent'))
const screen = computed(() => (aside.value ? at(310, 113, BOX[2], BOX[3], { scale: 0.58 }) : at(...BOX)))
const phone = computed(() => (is('scan') ? { x: 176, y: 172, turn: -7 } : span('sweep', 'sent') ? { x: 204, y: 150, turn: 7 } : { x: -260, y: 190, turn: -18 }))

// Half the distance between the two pinches, and the matching share of the exploded view.
const REACH: Record<string, number> = { scan: 160, sweep: 160, sent: 160, whole: 160, pinch: 160, lens: 196, screw: 232, one: 232, turn: 232, look: 232, back: 160 }
const PERCENT: Record<string, number> = { lens: 33, screw: 100 }
const reach = computed(() => REACH[beat.value]!)
const percent = computed(() => PERCENT[beat.value] ?? 0)
const exploding = computed(() => span('lens', 'screw'))

/** A hand is placed by the point it pinches with, which shows above it in the view. */
const hand = (px: number, py: number, mirrored: boolean) => ({ x: px - HAND * (mirrored ? 0.71 : 0.29), y: py - HAND * 0.31 })
const two = computed(() => span('pinch', 'screw') || is('back'))
const left = computed(() => {
  const gone = span('one', 'look')
  const [px, py] = gone || aside.value ? [180, 540] : is('whole') ? [344, 382] : [500 - reach.value, 352]
  return { ...hand(px, py, true), pinch: two.value, show: !gone && !aside.value, turn: gone || aside.value ? -24 : is('whole') ? 10 : 0 }
})
const right = computed(() => {
  const P: Record<string, [number, number]> = { whole: [656, 382], one: [640, 356], turn: [424, 362], look: [690, 374] }
  const [px, py] = aside.value ? [700, 560] : (P[beat.value] ?? [500 + reach.value, 352])
  return { ...hand(px, py, false), pinch: !aside.value && !is('whole', 'look'), show: !aside.value, turn: is('turn') ? -14 : is('look') ? 12 : is('whole') ? -10 : 0 }
})
const echoes = computed(() => {
  const P: Record<string, number> = { one: 650, turn: 400 }
  const one = P[beat.value]
  return [
    { x: 500 - reach.value, show: two.value, pinch: two.value, ring: is('pinch') },
    { x: one ?? 500 + reach.value, show: !aside.value && !is('whole', 'look'), pinch: !aside.value && !is('whole', 'look'), ring: is('pinch', 'one') },
  ]
})
const slot = computed(() => spot('slot'))
</script>
