<template>
  <div class="d-sky">
    <svg class="s-o" viewBox="0 0 700 450" :style="at(0, 0, 700, 450)">
      <path class="d-sky__stars" d="M60 60h.1M150 110h.1M90 230h.1M210 40h.1M260 390h.1M60 380h.1M330 70h.1M640 60h.1M660 210h.1M610 400h.1M420 410h.1M560 30h.1M160 330h.1M30 150h.1" />
      <ellipse v-for="(r, i) in [100, 165, 235]" :key="r" class="d-orbit" :class="{ on: i === 1 && k >= 3 }" cx="350" cy="225" :rx="r * 1.25" :ry="r * 0.72" />
    </svg>
    <div class="s-o d-sun" :style="at(305, 180, 90, 90)" />
    <div class="s-o d-planet" style="--c: var(--s-coral)" :style="at(236, 253, 34, 34)" />
    <div class="s-o d-planet" style="--c: var(--s-mint)" :style="at(110, 85, 50, 50)" />
    <div class="s-o d-planet d-planet--ring" :class="{ on: k === 4 }" style="--c: var(--s-violet)" :style="planet" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'

const props = defineProps<{ k: number; fr: boolean }>()
// Its middle is at (187, 259), then on the orbit at (442, 122).
const planet = computed(() => (props.k >= 3 ? at(407, 87, 70, 70) : at(152, 224, 70, 70, { scale: props.k === 2 ? 1.12 : 1 })))
</script>
