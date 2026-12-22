<template>
  <div class="d-game">
    <svg class="s-o" viewBox="0 0 240 340" :style="at(34, 16, 240, 340)">
      <ellipse class="d-game__floor" cx="120" cy="312" rx="86" ry="16" />
      <path class="d-knight" d="M92 206h56l8 100h-28l-8-66-8 66H84z" /><path class="d-knight d-knight--coat" d="M80 124c22-12 58-12 80 0l-8 92H88z" />
      <path class="d-knight" d="M80 126c-20 8-26 40-24 74h18l10-46zM160 126c20 8 26 40 24 74h-18l-10-46z" /><path class="d-knight" d="M90 56c0-40 60-40 60 0v46c-18 14-42 14-60 0z" /><path class="d-knight__slit" d="M100 70h40M120 70v26" /><path class="d-knight__plume" d="M120 26c4-22 34-22 38-2-14-6-26-2-38 2z" />
    </svg>
    <div class="s-o d-cell d-cell--arm" :class="{ on: k >= 3 }" :style="at(66, 190, 84, 84)" />
    <div v-for="i in 12" :key="i" class="s-o d-cell" :style="at(320 + ((i - 1) % 4) * 78, 62 + Math.floor((i - 1) / 4) * 78, 68, 68)">
      <svg v-if="ITEMS[i]" viewBox="0 0 48 48"><path :d="ITEMS[i]" /></svg>
    </div>
    <div class="s-o d-ring" :class="{ on: k === 2 || k === 3 }" :style="ring" />
    <svg class="s-o d-shield" :class="{ worn: k === 4 }" viewBox="0 0 48 48" :style="shield"><path d="M24 4l17 6v13c0 11-7 17-17 21C14 40 7 34 7 23V10z" /><path d="M24 11v26M13 21h22" /></svg>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'

const props = defineProps<{ k: number; fr: boolean }>()
const ITEMS: Record<number, string> = {
  1: 'M8 40l6-6M12 30l6 6M16 32L38 10l2-2-2 10-20 18z',
  3: 'M20 6h8v8l8 14a9 9 0 0 1-8 14h-8a9 9 0 0 1-8-14l8-14zM14 28h20',
  4: 'M14 14a9 9 0 1 1 9 9L38 38M32 32l-4 4M36 28l-3 3',
  5: 'M10 12h28v26H10zM10 20h28M20 12v-4h8v4',
  8: 'M24 8c10 8 14 14 14 20a14 14 0 0 1-28 0c0-6 4-12 14-20z',
  10: 'M12 40V20a12 12 0 0 1 24 0v20M8 40h32M18 24h12',
}
// The shield is in the second place of the second row.
const ring = computed(() => {
  if (props.k >= 3) return at(66, 190, 84, 84)
  return props.k === 0 ? at(320, 62, 68, 68) : at(398, 140, 68, 68)
})
const shield = computed(() => {
  if (props.k === 4) return at(62, 184, 92, 92)
  if (props.k === 3) return at(68, 180, 80, 80, { turn: -6 })
  return at(406, props.k === 2 ? 138 : 148, 52, 52, { scale: props.k === 2 ? 1.2 : 1 })
})
</script>
