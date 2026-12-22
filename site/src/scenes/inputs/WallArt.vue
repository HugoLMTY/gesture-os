<!-- The same gamepad on a wall: a little fellow projected over the furniture stands for the pointer. It stays in a bubble
     until the ring is full, takes it away, and the real lamp comes on. -->
<template>
  <div class="d-wall" :class="{ lit: k === 4 }">
    <div class="d-fit">
      <svg viewBox="0 0 466 350">
        <circle class="d-wall__glow" cx="74" cy="142" r="250" />
        <path class="d-wall__floor" d="M0 306h466v44H0z" />
        <path class="d-wall__wood" d="M70 160h8v140h-8zM46 298h56v8H46zM184 214h8v12h-8zM264 214h8v12h-8z" />
        <path class="d-wall__shade" d="M54 112h40l18 50H36z" />
        <path class="d-wall__sofa" d="M284 238a14 14 0 0 1 14-14h118a14 14 0 0 1 14 14v24h16v44H268v-44h16z" /><path class="d-wall__seat" d="M290 262h134v18H290z" />
        <path class="d-wall__sky" d="M184 60h88v62h-88z" /><path class="d-wall__hill" d="M184 122l28-36 20 22 14-14 26 28z" />
        <path class="d-wall__book" d="M192 176h12v28h-12z" /><path class="d-wall__book" d="M206 168h13v36h-13z" /><path class="d-wall__book" d="M221 180h11v24h-11z" />
        <path class="d-wall__lines" d="M2 306h264v-46h18v-22a14 14 0 0 1 14-14h118a14 14 0 0 1 14 14v22h18v46h16M174 209h108M184 60h88v62h-88z" />
        <path class="d-wall__lines d-wall__lines--lamp" d="M54 112h40l18 50H36z" />
      </svg>
      <div class="s-o d-bubble" :style="bubble">
        <svg viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="36" /><path d="M50 34a12 12 0 0 1 7 22v5H43v-5a12 12 0 0 1 7-22zM45 67h10" />
          <circle class="d-bubble__track" cx="50" cy="50" r="44" /><circle class="d-bubble__ring" :class="{ on: k === 2 }" cx="50" cy="50" r="44" pathLength="1" />
        </svg>
      </div>
      <div class="s-o d-fellow" :style="at(...(k === 1 || k === 2 ? BUBBLE : LAMP))">
        <svg viewBox="-20 -26 40 60"><ellipse cx="0" cy="26" rx="17" ry="4.500" /><rect x="-13" y="-19" width="26" height="38" rx="9" /><path :style="{ transform: `translateX(${k === 1 || k === 2 ? 4 : -4}px)` }" d="M-6-8h4v8h-4zM3-8h4v8H3z" /></svg>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'

const props = defineProps<{ k: number }>()
// Where the fellow stops: in the bubble, and beside the lamp.
const BUBBLE: [number, number] = [358, 150]
const LAMP: [number, number] = [142, 160]
const bubble = computed(() => {
  if (props.k === 3) return at(LAMP[0] - 50, LAMP[1] - 98, 100, 100, { scale: 0.5 })
  if (props.k === 4) return at(24, 88, 100, 100, { scale: 0.3, show: false })
  return at(BUBBLE[0] - 50, BUBBLE[1] - 50, 100, 100)
})
</script>
