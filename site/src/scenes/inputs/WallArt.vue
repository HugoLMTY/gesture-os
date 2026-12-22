<!-- The gamepad on a living room wall: a little fellow projected over the furniture stands for the pointer. It walks, jumps
     on the sofa and on the shelf, stays in a bubble until the ring is full, and takes the light to the lamp. -->
<template>
  <div class="d-wall" :class="{ lit: k === 7 || k === 8 }">
    <svg viewBox="0 0 660 370">
      <radialGradient id="d-lamp"><stop offset="0" stop-color="#ffd98a" /><stop offset="1" stop-color="#ffd98a" stop-opacity="0" /></radialGradient>
      <circle class="d-wall__glow" cx="84" cy="150" r="520" fill="url(#d-lamp)" />
      <path class="d-wall__floor" d="M0 322h660v48H0z" />
      <path class="d-wall__wood" d="M80 172h8v142h-8zM54 314h60v8H54zM318 198h8v13h-8zM408 198h8v13h-8z" />
      <path class="d-wall__shade" d="M62 116h44l21 56H41z" />
      <path class="d-wall__sofa" d="M452 246a16 16 0 0 1 16-16h138a16 16 0 0 1 16 16v28h18v48H434v-48h18z" /><path class="d-wall__seat" d="M456 274h162v20H456z" />
      <path class="d-wall__sky" d="M176 58h104v74H176z" /><path class="d-wall__hill" d="M176 132l34-42 24 26 16-16 30 32z" />
      <path class="d-wall__book" d="M314 154h13v32h-13z" /><path class="d-wall__book" d="M329 146h14v40h-14z" /><path class="d-wall__book" d="M345 160h12v26h-12z" />
      <path class="d-wall__lines" d="M2 322h432v-48h18v-28a16 16 0 0 1 16-16h138a16 16 0 0 1 16 16v28h18v48h18M300 192h134M176 58h104v74H176z" />
      <path class="d-wall__lines d-wall__lines--lamp" d="M62 116h44l21 56H41z" />
    </svg>
    <div class="s-o d-bubble" :style="bubble">
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="36" /><path d="M50 34a12 12 0 0 1 7 22v5H43v-5a12 12 0 0 1 7-22zM45 67h10" />
        <circle class="d-bubble__track" cx="50" cy="50" r="44" /><circle class="d-bubble__ring" :class="{ on: k === 5 }" cx="50" cy="50" r="44" pathLength="1" />
      </svg>
    </div>
    <div class="s-o d-fellow" :style="at(...SPOTS[k]!)">
      <svg :class="MOVES[k]" viewBox="-20 -26 40 60"><ellipse cx="0" cy="24" rx="15" ry="3.500" /><rect x="-13" y="-19" width="26" height="38" rx="9" /><path :style="{ transform: `translateX(${LEFT.includes(k) ? -4 : 4}px)` }" d="M-6-8h4v8h-4zM3-8h4v8H3z" /></svg>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'

const props = defineProps<{ k: number }>()
// Where the fellow is at each moment: by the lamp, along the floor, on the sofa, on the shelf, in the bubble until the
// ring is full, back to the lamp with the light, then down on the floor.
const SPOTS: [number, number][] = [[180, 292], [370, 292], [540, 244], [400, 162], [550, 108], [550, 108], [170, 136], [180, 292], [180, 292]]
// Two names for the same jump, so that one starts right after another.
const MOVES = ['', 'walks', 'jumps', 'jumps-again', 'jumps', '', '', '', 'jumps-again']
const LEFT = [3, 6, 7]
const bubble = computed(() => {
  if (props.k === 6) return at(120, 28, 100, 100, { scale: 0.55 })
  if (props.k === 7) return at(34, 96, 100, 100, { scale: 0.3, show: false })
  return at(500, 58, 100, 100, { show: props.k !== 8 })
})
</script>
