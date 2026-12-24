<!-- 18:00 in a meeting: seen from behind the table. A chart is taken with the mouse, goes out the top of the laptop and
     comes in the bottom of the wall screen in the same state (filter, chosen month, value). A colleague then taps a month
     on the tablet, the wall follows, and the chart comes back down by the same edge. -->
<template>
  <!-- Six o'clock, the second hand running. -->
  <svg class="s-o d-jme-clock d-z1 d-scenery" viewBox="0 0 100 100" :style="at(46, 44, 100, 100)">
    <circle cx="50" cy="50" r="46" class="d-jme-clock__face" />
    <path v-for="k in 12" :key="k" class="d-jme-clock__tick" d="M50 9v7" :transform="`rotate(${k * 30} 50 50)`" />
    <path class="d-jme-clock__min" d="M50 50V18" />
    <path class="d-jme-clock__hour" d="M50 50v23" />
    <path class="d-jme-clock__sec" d="M50 60V14" />
    <circle cx="50" cy="50" r="4.5" class="d-jme-clock__pin" />
  </svg>

  <!-- The wall screen: the agenda, until the chart takes its place. -->
  <div class="s-o d-tv d-jme-wall d-z3" :style="at(190, 8, 620, 292)">
    <div class="d-jme-agenda" :class="{ 'd-jme-agenda--off': onWall }">
      <p><b>{{ fr ? 'Réunion d’équipe' : 'Team meeting' }}</b><em>18:00</em></p>
      <span v-for="(row, k) in agenda" :key="row" :class="{ done: k === 0, now: k === 1 }">
        <i><Check v-if="k === 0" /><template v-else>{{ k + 1 }}</template></i>{{ row }}
      </span>
    </div>
  </div>

  <!-- The laptop: the notes, and the place of the chart. -->
  <div class="s-o d-tablet d-jme-laptop d-z3" :style="at(250, 327, 460, 165)">
    <div class="d-jme-notes">
      <b>Notes</b>
      <span v-for="(row, k) in agenda" :key="row" :class="{ done: k === 0, now: k === 1 }"><i><Check v-if="k === 0" /></i>{{ row }}<em v-if="k === 1" /></span>
    </div>
    <div class="d-jme-slot" :class="{ 'd-jme-slot--on': !is('pick', 'down'), 'd-jme-slot--gone': onWall }">
      <Presentation />
      <b>{{ fr ? 'Sur l’écran du mur' : 'On the wall screen' }}</b>
      <span :class="{ press: is('recall') }"><ArrowDown />{{ fr ? 'Reprendre' : 'Bring back' }}</span>
    </div>
  </div>
  <i class="s-o d-jme-table d-z3" :style="at(16, 494, 968, 40)" />
  <i class="s-o d-jme-base d-z3" :style="at(222, 491, 516, 13)" />

  <div class="s-o d-jme-mug d-z3" :style="at(204, 454, 34, 42)"><i /><i /><b /></div>

  <!-- The tablet on the table: the same months, to point at one from a seat. -->
  <div class="s-o d-tablet d-jme-remote d-z3" :class="{ 'd-jme-remote--live': onWall }" :style="at(730, 372, 172, 122)">
    <b><i />{{ fr ? 'Ventes' : 'Sales' }}</b>
    <div class="d-jme-remote__bars">
      <span v-for="(m, k) in months" :key="m.name" :class="{ on: k === tabletSel }"><i :style="{ height: `calc(var(--u) * ${m.v * 1.7})` }" /><em>{{ m.name[0] }}</em></span>
    </div>
  </div>

  <!-- The two edges the chart goes through, and the rings as it passes. The one it leaves lights first. -->
  <div class="s-o d-jme-edge d-z3" :class="{ 'd-jme-edge--second': goingUp, 'd-jme-edge--off': is('land', 'pick') }" :style="at(214, 288, 572, 12, { show: crossing })"><i /></div>
  <div class="s-o d-jme-edge d-z3" :class="{ 'd-jme-edge--second': goingDown, 'd-jme-edge--off': is('land', 'pick') }" :style="at(266, 327, 428, 12, { show: crossing })"><i /></div>
  <div class="s-o d-jme-wave d-z3" :class="{ on: is('cross', 'down') }" :style="at(500, 294, 0, 0)"><i /><i /></div>
  <div class="s-o d-jme-wave d-jme-wave--second d-z3" :class="{ on: is('cross', 'down') }" :style="at(500, 333, 0, 0)"><i /><i /></div>

  <!-- The chart: one drawing, only moved and scaled, so that it arrives in the state it left in. -->
  <div class="s-o d-jme-card d-z3" :class="{ 'd-jme-card--up': is('grab', 'drag', 'cross', 'down', 'recall'), 'd-jme-card--wall': onWall }" :style="card">
    <div class="d-jme-card__head">
      <GripVertical />
      <b>{{ fr ? 'Ventes' : 'Sales' }}</b>
      <span v-for="(r, k) in regions" :key="r" :class="{ on: k === 1 }">{{ r }}</span>
    </div>
    <div class="d-jme-plot" :class="{ 'd-jme-plot--late': is('answer', 'pick') }">
      <span v-for="(m, k) in months" :key="m.name" :class="{ on: k === sel }">
        <b>{{ fr ? `${m.v} k€` : `€${m.v}k` }}</b>
        <i :style="{ height: `calc(var(--u) * ${m.v * 2})` }" />
        <em>{{ m.name }}</em>
      </span>
    </div>
  </div>

  <div class="s-o d-jme-flash d-z3" :class="{ on: is('land') }" :style="at(190, 8, 620, 292)"><i /></div>

  <!-- Colleagues seen from behind: their heads go up with the chart. -->
  <svg v-for="(m, k) in MATES" :key="k" class="s-o d-jme-mate d-z4" :class="[`d-jme-mate--${k}`, { 'd-jme-mate--looking': looking }]" viewBox="0 0 150 160" :style="at(m.x, m.y, m.w, m.w * 1.067)">
    <g class="d-jme-mate__breath">
      <path class="d-jme-mate__body" d="M4 160c0-52 28-76 71-76s71 24 71 76z" />
      <g class="d-jme-mate__head">
        <path class="d-jme-mate__skin" d="M61 62h28v30q-14 10-28 0z" />
        <circle cx="42" cy="56" r="8" class="d-jme-mate__skin" />
        <circle cx="108" cy="56" r="8" class="d-jme-mate__skin" />
        <path v-if="k" class="d-jme-mate__hair" d="M42 54C40 4 110 4 108 54c2 22 6 34 10 42-18 10-68 10-86 0 4-8 8-20 10-42z" />
        <path v-else class="d-jme-mate__hair" d="M75 17c22 0 34 16 34 36 0 24-16 34-34 34s-34-10-34-34c0-20 12-36 34-36z" />
      </g>
    </g>
  </svg>

  <!-- Lina asks, and taps the month on the tablet. -->
  <div class="s-o d-jme-say d-z4" :style="at(826, 310, undefined, undefined, { show: is('ask', 'tap'), scale: is('ask', 'tap') ? 1 : 0.7 })">{{ fr ? 'Et en août ?' : 'And August?' }}</div>
  <div class="s-o d-jme-tap d-z4" :class="{ on: is('tap') }" :style="at(849, 443, 0, 0)"><i /><i /></div>
  <Pointer class="d-jme-finger d-z4" touch :x="finger.x" :y="finger.y" :show="is('ask', 'tap', 'answer')" :down="is('tap')" />
  <div class="s-o d-jme-name d-z4" :style="at(finger.x, finger.y, 0, 0, { show: is('ask', 'tap', 'answer') })"><span>Lina</span></div>

  <!-- What the tap sends to the wall. -->
  <div class="s-o d-jme-dot d-z4" :class="{ on: is('answer') }" :style="at(sent ? 616 : 849, sent ? 196 : 443, 0, 0, { show: is('answer') })"><i /></div>
  <div class="s-o d-jme-tap d-jme-tap--wall d-z4" :class="{ on: is('answer') }" :style="at(616, 196, 0, 0)"><i /><i /></div>

  <!-- Paco's mouse. -->
  <div class="s-o d-jme-tap d-jme-tap--mouse d-z4" :class="{ on: is('pick') }" :style="at(658, 420, 0, 0)"><i /><i /></div>
  <div class="s-o d-jme-tap d-z4" :class="{ on: is('recall') }" :style="at(557, 453, 0, 0)"><i /><i /></div>
  <div class="s-o d-jme-hold d-z4" :class="{ on: is('grab') }" :style="at(527, 350, 0, 0, { show: is('grab') })">
    <svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" /></svg>
  </div>
  <Pointer class="d-jme-mouse d-z4" name="Paco" color="var(--s-violet)" :x="mouse.x" :y="mouse.y" :down="is('grab', 'drag', 'cross', 'recall')" />
</template>

<script lang="ts">
export const score = {
  beats: ['pick', 'grab', 'drag', 'cross', 'land', 'ask', 'tap', 'answer', 'recall', 'down'],
  rest: 'cross',
  pace: 950,
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { ArrowDown, Check, GripVertical, Presentation } from '@lucide/vue'
import Pointer from '../../stage/Pointer.vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'

const { is, span, fr } = useScene()

const MATES = [
  { x: 30, y: 350, w: 164 },
  { x: 874, y: 372, w: 140 },
]

const agenda = computed(() => (fr.value ? ['Budget', 'Ventes', 'Planning'] : ['Budget', 'Sales', 'Planning']))
const regions = computed(() => (fr.value ? ['Tout', 'Nord', 'Sud'] : ['All', 'North', 'South']))
const months = computed(() => {
  const names = fr.value ? ['Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep'] : ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep']
  return [22, 28, 25, 32, 27, 38].map((v, k) => ({ v, name: names[k]! }))
})

/** September is Paco's, August is asked for: it stays chosen until the next click. */
const sel = computed(() => (span('answer') ? 4 : 5))
const tabletSel = computed(() => (span('tap') ? 4 : 5))

const onWall = computed(() => span('land', 'recall'))
const looking = computed(() => span('cross', 'recall'))
const goingUp = computed(() => is('drag', 'cross'))
const goingDown = computed(() => is('recall', 'down'))
const crossing = computed(() => goingUp.value || goingDown.value)
const sent = computed(() => is('answer'))

/** The card is 320 × 172, drawn with its visual top left corner at (x, y). */
const put = (x: number, y: number, scale: number, turn = 0) => at(x - 160 * (1 - scale), y - 86 * (1 - scale), 320, 172, { scale, turn })
const card = computed(() => {
  if (is('grab')) return put(414, 328, 0.9, -1.5)
  if (is('drag')) return put(372, 274, 0.94, -3.5)
  if (is('cross')) return put(340, 228, 1, -2)
  if (is('land', 'ask', 'tap', 'answer')) return put(234.5, 11, 1.66)
  if (is('recall')) return put(258, 34, 1.51, 0.8)
  if (is('down')) return put(350, 250, 0.98, 2.5)
  return put(420, 335, 0.86)
})

const mouse = computed(() => {
  if (is('grab')) return { x: 527, y: 350 }
  if (is('drag')) return { x: 490, y: 291 }
  if (is('cross')) return { x: 465, y: 246 }
  if (is('land')) return { x: 672, y: 470 }
  if (is('ask', 'tap')) return { x: 640, y: 458 }
  if (is('answer')) return { x: 600, y: 468 }
  if (is('recall', 'down')) return { x: 557, y: 453 }
  return { x: 658, y: 420 }
})
const finger = computed(() => (is('tap') ? { x: 849, y: 443 } : is('answer') ? { x: 868, y: 468 } : { x: 860, y: 466 }))
</script>
