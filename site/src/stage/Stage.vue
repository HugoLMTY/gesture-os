<!-- A wide animated scene of the public page: 1000 × 520 units, played while it is on screen. -->
<template>
  <div ref="root" v-parallax="'stage'" class="d-stage" :class="{ 'd-stage--close': close }" aria-hidden="true">
    <div class="s-stage" :class="{ 's-stage--still': still }"><component :is="scene" /></div>
  </div>
</template>

<script setup lang="ts">
import { provide, ref, type Component } from 'vue'
import { CLOCK, still, useBeats } from './beats'
import { vParallax } from './motion'

const props = defineProps<{ scene: Component; beats: string[]; rest: string; close?: boolean }>()
const root = ref<HTMLElement>()
provide(CLOCK, useBeats(props, root).clock)
</script>
