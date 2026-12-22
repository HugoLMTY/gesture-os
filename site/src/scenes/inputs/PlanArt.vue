<!-- The plan of a room. The armchair goes from the middle to the window. -->
<template>
  <div class="d-plan">
    <svg class="s-o" viewBox="0 0 600 410" :style="at(0, 0, 600, 410)">
      <path class="d-plan__wall" d="M380 34H40v342h520V34h-24" /><path class="d-plan__glass" d="M380 34h156" />
      <path d="M70 120h64v176H70zM70 120v-12h64v12M70 296v12h64v-12M86 128v160M86 208h48" />
      <rect x="176" y="112" width="62" height="78" rx="10" />
      <circle cx="500" cy="318" r="30" /><path d="M500 318c-4-14-16-20-22-18M500 318c12-10 22-8 24-2M500 318c0 12-8 20-14 20M500 318c-2-16 6-24 12-24" />
    </svg>
    <div class="s-o d-chair" :style="at(chair[0], chair[1], 124, 124)">
      <svg viewBox="0 0 124 124"><g :style="{ transform: `rotate(${k === 4 ? 150 : 0}deg)` }"><rect class="d-chair__seat" x="34" y="34" width="56" height="56" rx="12" /><path d="M34 50v34M90 50v34M42 44h40" /></g>
        <circle class="d-lasso" :class="{ on: k === 2, kept: k === 3 }" cx="62" cy="62" r="60" pathLength="100" /></svg>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'

const props = defineProps<{ k: number; fr: boolean }>()
// The pen draws from the right of the circle, 60 units from its middle: `pen` in Inputs.vue follows.
const chair = computed(() => (props.k >= 3 ? [388, 58] : [158, 198]) as [number, number])
</script>
