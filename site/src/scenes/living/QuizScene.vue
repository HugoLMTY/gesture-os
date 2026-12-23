<!-- Quiz night: one question on the TV, two gamepads, two selections of their own colours. -->
<template>
  <div class="s-o d-tv d-nt-quiz d-z1 d-scenery" :style="at(200, 12, 600, 346)">
    <div v-for="(p, k) in PLAYERS" :key="k" class="s-o d-nt-score" :style="[at(k ? 484 : 16, 14, 100, 56, { scale: k === 0 && is('reveal') ? 1.14 : 1 }), { background: p }]">
      <Gamepad2 />
      <b><span :style="{ translate: k === 0 && is('reveal') ? '0 -50%' : '0 0' }"><i>2</i><i>{{ k ? 2 : 3 }}</i></span></b>
    </div>
    <p class="s-o d-nt-question" :style="at(126, 14, 348, 56)">{{ fr ? 'Combien de pattes a une araignée ?' : 'How many legs does a spider have?' }}</p>
    <i class="s-o d-nt-time" :style="at(16, 82, 568, 8)" />
    <i class="s-o d-nt-time d-nt-time--left" :style="at(16, 82, left, 8)" />
    <div v-for="(n, i) in ANSWERS" :key="n" class="s-o d-nt-answer" :class="{ right: is('reveal') && i === RIGHT, wrong: is('reveal') && i !== RIGHT }"
      :style="[at(BOXES[i]![0], BOXES[i]![1], 276, 108, { scale: is('reveal') && i === RIGHT ? 1.04 : 1 }), takenBy(i) === undefined ? {} : { '--taken': PLAYERS[takenBy(i)!] }]"
      :data-taken="takenBy(i)">
      <b>{{ n }}</b>
      <!-- Whose answer it is stays said, after the ring has gone elsewhere. -->
      <span class="d-nt-chosen" :class="{ on: takenBy(i) !== undefined }"><Gamepad2 /></span>
      <span class="d-nt-check" :class="{ on: is('reveal') && (i === RIGHT || takenBy(i) !== undefined), no: i !== RIGHT }"><component :is="i === RIGHT ? Check : X" /></span>
    </div>
    <div v-for="(p, k) in PLAYERS" :key="`ring-${k}`" class="s-o d-nt-ring" :style="[at(BOXES[at_[k]!]![0] - 8, BOXES[at_[k]!]![1] - 8, 292, 124, { show: !is('reveal') }), { borderColor: p }]" />
    <b class="s-o d-nt-plus" :style="at(118, is('reveal') ? 27 : 46, 44, undefined, { show: is('reveal') })">+1</b>
  </div>
  <svg class="s-o d-nt-table d-z3 d-scenery" viewBox="0 0 690 62" :style="at(155, 454, 690, 62)"><rect x="0" y="0" width="690" height="18" rx="9" /><path d="M52 18h20l-6 44h-12zM618 18h20l-2 44h-12z" /></svg>
  <svg class="s-o d-nt-popcorn d-z3 d-scenery" viewBox="0 0 120 92" :style="at(440, 370, 120, 92)">
    <g class="corn"><circle cx="28" cy="34" r="13" /><circle cx="46" cy="24" r="15" /><circle cx="68" cy="20" r="14" /><circle cx="88" cy="30" r="14" /><circle cx="60" cy="34" r="16" /><circle cx="40" cy="40" r="13" /><circle cx="80" cy="40" r="13" /></g>
    <path class="bowl" d="M10 40h100l-14 46a8 8 0 0 1-8 6H32a8 8 0 0 1-8-6z" />
    <path class="stripe" d="M32 42l8 48M60 42v48M88 42l-8 48" />
  </svg>
  <Pad :x="208" :y="366" :w="164" :color="PLAYERS[0]" :dir="is('move') ? 'right' : undefined" :press="is('first') ? 'a' : undefined" />
  <Pad :x="628" :y="366" :w="164" :color="PLAYERS[1]" :dir="is('move') ? 'left' : is('first') ? 'up' : undefined" :press="is('second') ? 'a' : undefined" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Check, Gamepad2, X } from '@lucide/vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import Pad from './Pad.vue'

const { is, span, beat, fr } = useScene()
// Not the chart tokens: they are all blues in the light theme, and this ground is night in both.
const PLAYERS = ['var(--primary)', 'var(--s-coral)']
const ANSWERS = [6, 8, 10, 12]
const RIGHT = 1
const BOXES: [number, number][] = [[16, 102], [308, 102], [16, 222], [308, 222]]
/** The tile each gamepad's selection is on. */
const at_ = computed(() => [is('ask') ? 0 : 1, is('ask') ? 3 : is('move') ? 2 : 0])
const takenBy = (i: number) => (i === 1 && span('first') ? 0 : i === 0 && span('second') ? 1 : undefined)
const left = computed(() => ({ ask: 568, move: 420, first: 270, second: 120 })[beat.value] ?? 0)
</script>
