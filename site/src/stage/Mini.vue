<!-- A small animated scene in a card: 360 × 210 units, played in a loop while it is on screen. The same clock as a
     stage (beats.ts), the same drawings (`s-o`, `at()`), one scene only. -->
<template>
  <div ref="root" v-parallax="'stage'" class="d-mini" :class="{ 'd-mini--paused': paused }" :style="{ '--beat': `${MOVE}ms` }" aria-hidden="true">
    <div class="s-stage" :class="{ 's-stage--still': still }"><component :is="scene" /></div>
  </div>
</template>

<script setup lang="ts">
import { provide, ref, type Component } from 'vue'
import { CLOCK, paused, still, useBeats } from './beats'
import { vParallax } from './motion'

// A move lasts `MOVE` (`--beat`: beyond.scss and the scenes' own sheets time everything on it), then the scene rests
// for `REST` before the next beat. A stage rests longer: 0.85 s of move in a beat of 1.5 s.
const MOVE = 1050
const REST = 200

const props = defineProps<{ scene: Component; beats: string[]; rest: string }>()
const root = ref<HTMLElement>()
const { clock } = useBeats({ get beats() { return props.beats }, get rest() { return props.rest }, pace: MOVE + REST }, root)
provide(CLOCK, clock)
</script>
