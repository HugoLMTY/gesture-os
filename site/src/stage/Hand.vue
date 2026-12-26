<!-- A bare hand as hand tracking sees it: a soft shape, and its 21 points. -->
<template>
  <div class="s-o d-hand" :style="at(x, y, size, size, { show, turn })">
    <svg viewBox="0 0 330 240" :class="{ mirror }">
      <path class="d-hand__palm" :d="palm" />
      <path class="d-hand__flesh" :d="bones" />
      <path class="d-hand__bone" :d="bones" />
      <circle v-for="(p, i) in points" :key="i" :r="i === 4 || i === 8 ? 7 : 4.5" :class="{ tip: i === 4 || i === 8 }" :style="{ transform: `translate(${p[0]}px, ${p[1]}px)` }" />
    </svg>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from './beats'
import { BONES, handPoints } from './hand'

const props = withDefaults(defineProps<{ x: number; y: number; pinch?: boolean; mirror?: boolean; size?: number; turn?: number; show?: boolean }>(), {
  size: 190,
  turn: 0,
  show: true,
})
const points = computed(() => handPoints(props.pinch))
const line = (list: number[]) => 'M' + list.map((i) => points.value[i]!.join(' ')).join('L')
const bones = computed(() => BONES.map(line).join(''))
const palm = computed(() => line([0, 1, 5, 9, 13, 17]) + 'Z')
</script>
