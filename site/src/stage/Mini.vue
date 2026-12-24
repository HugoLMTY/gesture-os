<!-- A small animated scene in a card: 360 × 210 units, played in a loop while it is on screen. The same clock as a
     stage (beats.ts), the same drawings (`s-o`, `at()`), one scene only. -->
<template>
  <div ref="root" v-parallax="'stage'" class="d-mini" :class="{ 'd-mini--paused': paused }" aria-hidden="true">
    <div class="s-stage" :class="{ 's-stage--still': still }"><component :is="scene" /></div>
  </div>
</template>

<script setup lang="ts">
import { provide, ref, type Component } from 'vue'
import { CLOCK, paused, still, useBeats } from './beats'
import { vParallax } from './motion'

const props = defineProps<{ scene: Component; beats: string[]; rest: string }>()
const root = ref<HTMLElement>()
const { clock } = useBeats({ get beats() { return props.beats }, get rest() { return props.rest } }, root)
provide(CLOCK, clock)
</script>
