<!-- Paco: a meeting room seen from the back. A chart goes out the top of the laptop and comes in the bottom of the wall
     screen, so the movement is upward, and the others look up with it. The two facing edges light up and ring as in the
     handoff of TripScene; each bar is inside its screen and before the chart, which passes over it. -->
<template>
  <svg class="s-o d-ev-clock d-z1 d-scenery" viewBox="0 0 100 100" :style="at(66, 46, 96, 96)">
    <circle cx="50" cy="50" r="46" class="d-ev-clock__face" />
    <path v-for="k in 12" :key="k" class="d-ev-clock__tick" :d="k % 3 ? 'M50 10v5' : 'M50 10v11'" :transform="`rotate(${k * 30} 50 50)`" />
    <!-- Six o'clock. -->
    <path class="d-ev-clock__min" d="M50 50V18" />
    <path class="d-ev-clock__hour" d="M50 50v22" />
    <circle cx="50" cy="50" r="5" class="d-ev-clock__pin" />
  </svg>

  <div class="s-o d-tv d-ev-wall d-z2 d-scenery" :style="at(220, 28, 560, 220)">
    <i class="s-o s-glow" :style="at(20, 206, 520, 14, { show: is('push', 'cross') })" />
    <!-- Waiting: the slide of the meeting. -->
    <div class="s-o d-ev-agenda" :style="at(40, 36, 480, 150, { show: !on })">
      <b>{{ fr ? 'Réunion de 18 h' : '6 pm meeting' }}</b><i class="s-ln" style="width: 62%" /><i class="s-ln" style="width: 46%" />
    </div>
    <b class="s-o d-ev-title" :style="at(40, 16, undefined, undefined, { show: span('show') })">{{ fr ? 'Visites' : 'Visitors' }}</b>
    <div class="s-o d-ev-up" :class="{ 'd-ev-up--coming': !looking }" :style="big"><Chart /></div>
    <i class="s-o s-wave" :class="{ on: ringing }" :style="at(348, 220, 0, 0)" />
  </div>

  <i class="s-o d-ev-table d-z3 d-scenery" :style="at(82, 454, 836, 42)" />
  <div class="s-o d-tablet d-ev-laptop d-z3 d-scenery" :style="at(354, 298, 292, 144)">
    <i class="s-o s-glow" :style="at(20, 0, 252, 14, { show: is('push', 'cross') })" />
    <b class="s-o" :style="at(16, 14)">Notes</b>
    <i v-for="(w, k) in [104, 90, 110, 74]" :key="k" class="s-o s-ln" :style="at(16, 48 + k * 22, w, 8)" />
    <i class="s-o d-ev-slot" :style="at(150, 24, 126, 100, { show: !is('notes') })" />
    <div class="s-o d-ev-mine" :style="at(154, 24, 118, 100, { show: is('notes') })"><Chart /></div>
    <i class="s-o s-wave" :class="{ on: ringing }" :style="at(214, 0, 0, 0)" />
  </div>
  <i class="s-o d-ev-base d-z3 d-scenery" :style="at(330, 441, 340, 15)" />

  <!-- Seen from behind, between the visitor and the table. -->
  <svg v-for="(m, k) in MATES" :key="k" class="s-o d-ev-mate d-z4" viewBox="0 0 150 150" :style="at(m.x, 348, 146, 146)">
    <path class="d-ev-mate__body" d="M8 146c0-44 26-62 67-62s67 18 67 62z" />
    <g class="d-ev-mate__top" :style="{ rotate: `${looking ? m.turn : 0}deg`, translate: looking ? '0 -10px' : '0 0' }">
      <path class="d-ev-mate__skin" d="M61 60h28v30q-14 10-28 0z" />
      <circle cx="42" cy="54" r="8" class="d-ev-mate__skin" />
      <circle cx="108" cy="54" r="8" class="d-ev-mate__skin" />
      <path v-if="k" class="d-ev-mate__hair" d="M42 52C40 4 110 4 108 52c2 22 6 34 10 42-18 10-68 10-86 0 4-8 8-20 10-42z" />
      <path v-else class="d-ev-mate__hair" d="M75 15c22 0 34 16 34 36 0 24-16 34-34 34s-34-10-34-34c0-20 12-36 34-36z" />
    </g>
  </svg>

  <!-- What the others make of it. -->
  <div class="s-o d-ev-say d-z4" :style="at(800, 304, undefined, undefined, { show: is('talk'), scale: is('talk') ? 1 : 0.7 })">{{ fr ? 'Bravo !' : 'Nice one!' }}</div>
  <div class="s-o d-ev-fly d-z3 d-scenery" :class="{ 'd-ev-fly--half': is('cross') }" :style="card"><div><Chart /></div></div>
  <Pointer class="d-z3 d-scenery" name="Paco" color="#6d3fc4" :x="pointer[0]" :y="pointer[1]" :down="is('grab', 'push', 'cross')" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import Pointer from '../../stage/Pointer.vue'
import { at, stopped } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import Chart from './Chart.vue'

const MATES = [
  { x: 112, y: 348, turn: 11 },
  { x: 744, y: 348, turn: -11 },
]
const { is, span, fr } = useScene()
/** The wall shows the chart, or is about to. */
const on = computed(() => span('cross'))
const looking = computed(() => span('show'))
// The rest beat is the crossing, and the stage's still rule does not reach the rings' pseudo-elements.
const ringing = computed(() => is('cross') && !stopped.value)
// The wall's copy. Before the crossing it is hidden under the bottom edge; at the loop's end it fades where it is.
const big = computed(() => {
  if (is('push')) return at(292, 236, 112, 96, { show: false })
  if (is('cross')) return at(292, 172, 112, 96)
  return at(40, 52, 480, 152, { show: looking.value })
})
// The carried one: on the laptop, half out of it, then only its lower half, the rest being on the wall already.
const card = computed(() => {
  if (is('grab')) return at(506, 316, 112, 96, { turn: -2 })
  if (is('push')) return at(512, 248, 112, 96)
  // Under the wall's bezel: the chart passes behind the edge.
  if (is('cross')) return at(512, 255, 112, 48)
  return at(is('notes') ? 508 : 512, is('notes') ? 322 : 200, 112, 96, { show: false })
})
const pointer = computed<[number, number]>(() =>
  is('notes') ? [470, 402] : is('grab') ? [566, 366] : is('push') ? [574, 304] : is('cross') ? [576, 298] : [590, 398],
)
</script>
