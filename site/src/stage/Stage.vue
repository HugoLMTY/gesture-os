<!-- A wide animated scene of the public page: 1000 × 520 units, played while it is on screen. -->
<template>
  <div ref="root" v-parallax="'stage'" class="d-stage" :class="{ 'd-stage--close': close }" aria-hidden="true">
    <div class="s-stage" :class="{ 's-stage--still': still }"><component :is="scene" /></div>
  </div>
</template>

<script setup lang="ts">
import { computed, provide, ref, watch, type Component } from 'vue'
import { CLOCK, paused, still, useBeats, WHO } from './beats'
import { vParallax } from './motion'

const props = defineProps<{ scene: Component; beats: string[]; rest: string; close?: boolean; who?: string }>()
const emit = defineEmits<{ beat: [name: string] }>()
const root = ref<HTMLElement>()
const { clock, go } = useBeats(props, root)
provide(CLOCK, clock)
provide(WHO, computed(() => props.who))
watch(clock.beat, (name) => emit('beat', name), { immediate: true })
// With people, the pause button shows the chosen one's picture: a gesture stopped half way says nothing.
watch(paused, (value) => value && props.who && go(props.rest))
defineExpose({ go })
</script>
