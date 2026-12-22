<template>
  <div class="d-game">
    <div class="d-fit">
      <svg class="s-o" viewBox="0 0 240 340" :style="at(4, 22, 210, 298)">
        <ellipse class="d-game__floor" cx="120" cy="312" rx="86" ry="16" />
        <path class="d-knight" d="M92 206h56l8 100h-28l-8-66-8 66H84z" /><path class="d-knight d-knight--coat" d="M80 124c22-12 58-12 80 0l-8 92H88z" />
        <path class="d-knight" d="M80 126c-20 8-26 40-24 74h18l10-46zM160 126c20 8 26 40 24 74h-18l-10-46z" /><path class="d-knight" d="M90 56c0-40 60-40 60 0v46c-18 14-42 14-60 0z" /><path class="d-knight__slit" d="M100 70h40M120 70v26" /><path class="d-knight__plume" d="M120 26c4-22 34-22 38-2-14-6-26-2-38 2z" />
      </svg>
      <div class="s-o d-cell d-cell--arm" :class="{ on: k >= 3 }" :style="at(...ARM)" />
      <div v-for="i in 9" :key="i" class="s-o d-cell" :style="at(...cell(i))">
        <svg v-if="ITEMS[i]" viewBox="0 0 48 48"><path :d="ITEMS[i]" /></svg>
      </div>
      <div class="s-o d-ring" :class="{ on: k === 2 || k === 3 }" :style="at(...(k >= 3 ? ARM : cell(k ? SHIELD : 1)))" />
      <svg class="s-o d-shield" :class="{ worn: k === 4 }" viewBox="0 0 48 48" :style="shield"><path d="M24 4l17 6v13c0 11-7 17-17 21C14 40 7 34 7 23V10z" /><path d="M24 11v26M13 21h22" /></svg>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'

type Box = [number, number, number, number]
const props = defineProps<{ k: number; fr: boolean }>()
const ITEMS: Record<number, string> = {
  1: 'M8 40l6-6M12 30l6 6M16 32L38 10l2-2-2 10-20 18z',
  3: 'M20 6h8v8l8 14a9 9 0 0 1-8 14h-8a9 9 0 0 1-8-14l8-14zM14 28h20',
  4: 'M10 12h28v26H10zM10 20h28M20 12v-4h8v4',
  6: 'M24 8c10 8 14 14 14 20a14 14 0 0 1-28 0c0-6 4-12 14-20z',
  8: 'M12 40V20a12 12 0 0 1 24 0v20M8 40h32M18 24h12',
}
const ARM: Box = [30, 172, 78, 78]
const SHIELD = 5
const cell = (i: number): Box => [228 + ((i - 1) % 3) * 74, 66 + Math.floor((i - 1) / 3) * 74, 64, 64]
const shield = computed(() => {
  if (props.k === 4) return at(26, 168, 86, 86)
  if (props.k === 3) return at(32, 162, 74, 74, { turn: -6 })
  const [x, y] = cell(SHIELD)
  return at(x + 8, y + (props.k === 2 ? 2 : 8), 48, 48, { scale: props.k === 2 ? 1.2 : 1 })
})
</script>
