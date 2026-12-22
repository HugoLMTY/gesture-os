<template>
  <div class="s-o d-floor" :style="at(110, 350, 780, 150)" />
  <svg class="s-o d-holo d-bench" viewBox="0 0 1000 520" :style="at(0, 0, 1000, 520)">
    <rect class="skin" x="330" y="236" width="360" height="190" rx="12" />
    <path class="holes" v-for="y in [256, 270, 300, 314, 328, 346, 360, 374, 396, 410]" :key="y" :d="`M350 ${y}h322`" />
    <g><rect class="chip" x="380" y="292" width="128" height="62" rx="6" /><path d="M392 292v-8M412 292v-8M432 292v-8M452 292v-8M472 292v-8M492 292v-8M392 354v8M412 354v8M432 354v8M452 354v8M472 354v8M492 354v8" /><rect x="420" y="308" width="34" height="30" rx="3" /></g>
    <path class="wire a" d="M472 284C480 170 700 150 742 196" /><path class="wire b" d="M452 284C450 120 730 100 762 196" />
    <path class="wire c" :class="{ bad: is('warn') }" :d="wire" />
    <circle v-if="is('warn')" class="alarm" cx="782" cy="196" r="10" />
  </svg>
  <Gadget class="s-o" :style="at(662, 114, 200, 150)" :lit="is('light', 'admire')" />
  <div class="s-o d-tag d-tag--bad" :style="at(800, 206, undefined, undefined, { show: is('warn', 'grab') })">{{ fr ? 'Il manque la masse' : 'Ground is missing' }}</div>
  <div class="s-o d-tag on" :style="at(130, 270, undefined, undefined, { show: is('plug', 'light', 'admire') })">{{ fr ? 'Câblage vérifié' : 'Wiring checked' }}</div>
  <Hand :x="hand[0]" :y="hand[1]" :pinch="is('grab', 'pull', 'plug')" :size="200" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import Hand from '../../stage/Hand.vue'
import Gadget from './Gadget.vue'

const { is, fr } = useScene()
// The loose end of the third wire, then the hand that holds it: the pinch is at (59, 64) of a hand of 200.
const end = computed<[number, number]>(() => (is('warn', 'grab') ? [700, 470] : is('pull') ? [600, 430] : [560, 396]))
const wire = computed(() => `M782 196C860 330 ${end.value[0] + 90} ${end.value[1] + 40} ${end.value[0]} ${end.value[1]}`)
const hand = computed<[number, number]>(() => (is('warn') ? [760, 440] : is('light', 'admire') ? [610, 420] : [end.value[0] - 59, end.value[1] - 64]))
</script>
