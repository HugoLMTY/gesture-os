<!-- A small animated scene in a card: 360 × 210 units, played in a loop while it is on screen. The same clock as a
     stage (beats.ts), the same drawings (`s-o`, `at()`), one scene only. -->
<template>
  <div ref="root" v-parallax="'stage'" class="d-mini" :class="{ 'd-mini--paused': paused }" :style="{ '--beat': `${PACE}ms` }" aria-hidden="true">
    <div class="s-stage" :class="{ 's-stage--still': still }"><component :is="scene" /></div>
  </div>
</template>

<script setup lang="ts">
import { provide, ref, type Component } from 'vue'
import { CLOCK, paused, still, useBeats } from './beats'
import { vParallax } from './motion'

// Faster than a stage, and the moves (beyond.scss, `--beat`) last the whole beat: nothing lands and waits.
const PACE = 1150

const props = defineProps<{ scene: Component; beats: string[]; rest: string }>()
const root = ref<HTMLElement>()
const { clock } = useBeats({ get beats() { return props.beats }, get rest() { return props.rest }, pace: PACE }, root)
provide(CLOCK, clock)
</script>
