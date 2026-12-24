<!-- Teardown on the big screen of the lab. Two bare hands pinch the pair and pull it apart, then one hand turns it
     until the hollow of an arm faces us. -->
<template>
  <div class="s-o l-apart-stand d-z2 d-scenery" :style="at(440, 458, 120, 26)" />
  <div class="s-o l-apart-bench d-z2 d-scenery" :style="at(-200, 482, 1400, 70)" />

  <!-- The big screen. -->
  <AppWindow class="s-o l-apart-app d-z2" :style="at(...BOX)" :project="fr ? 'Lunettes' : 'Glasses'" :view="2" :dock="['views', 'apart', 'xray']" :active="exploding ? 'apart' : 'views'">
    <Set v-model:marks="marks" :build="apart" :beat="beat" />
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
import { useMarks } from './marks'
import { apart } from './sets/apart'
import Set from './three/Set.vue'

const { is, span, beat, fr } = useScene()
const BOX: [number, number, number, number] = [160, 22, 680, 436]
// Heights of the gauge, of the points in the view and of the label.
const COTE = 96
const ECHO = 226
const TAG = 108
const HAND = 176
const { marks, spot } = useMarks(BOX)

// Half the distance between the two pinches, and the matching share of the exploded view.
const REACH: Record<string, number> = { whole: 160, pinch: 160, lens: 186, arm: 210, screw: 232, one: 232, turn: 232, look: 232, back: 160 }
const PERCENT: Record<string, number> = { lens: 33, arm: 66, screw: 100 }
const reach = computed(() => REACH[beat.value]!)
const percent = computed(() => PERCENT[beat.value] ?? 0)
const exploding = computed(() => span('lens', 'screw'))

/** A hand is placed by the point it pinches with, which shows above it in the view. */
const hand = (px: number, py: number, mirrored: boolean) => ({ x: px - HAND * (mirrored ? 0.71 : 0.29), y: py - HAND * 0.31 })
const two = computed(() => span('pinch', 'screw') || is('back'))
const left = computed(() => {
  const gone = span('one', 'look')
  const [px, py] = gone ? [180, 540] : is('whole') ? [344, 382] : [500 - reach.value, 352]
  return { ...hand(px, py, true), pinch: two.value, show: !gone, turn: gone ? -24 : is('whole') ? 10 : 0 }
})
const right = computed(() => {
  const P: Record<string, [number, number]> = { whole: [656, 382], one: [640, 356], turn: [424, 362], look: [690, 374] }
  const [px, py] = P[beat.value] ?? [500 + reach.value, 352]
  return { ...hand(px, py, false), pinch: !is('whole', 'look'), show: true, turn: is('turn') ? -14 : is('look') ? 12 : is('whole') ? -10 : 0 }
})
const echoes = computed(() => {
  const P: Record<string, number> = { one: 650, turn: 400 }
  const one = P[beat.value]
  return [
    { x: 500 - reach.value, show: two.value, pinch: two.value, ring: is('pinch') },
    { x: one ?? 500 + reach.value, show: !is('whole', 'look'), pinch: !is('whole', 'look'), ring: is('pinch', 'one') },
  ]
})
const slot = computed(() => spot('slot'))
</script>
