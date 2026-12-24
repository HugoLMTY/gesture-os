<!-- One mounted scene of a stage, with its own clock: during a cross-fade two of them play side by side. A moment whose
     people all share its scene gets no wrapper. -->
<template>
  <div v-if="layered" ref="box" class="d-take" :class="{ 'd-take--wide': !close, 'd-take--paced': pace }" :style="pace ? { '--beat': `${pace}ms` } : undefined">
    <component :is="scene" />
  </div>
  <component :is="scene" v-else />
</template>

<script setup lang="ts">
import { computed, onMounted, provide, ref, toRef, watch, type Component } from 'vue'
import { CLOCK, paused, REST, useBeats, WHO } from './beats'

/** How long a scene takes to give way to another, in ms. */
const FADE = 260

const props = defineProps<{
  scene: Component
  beats: string[]
  rest: string
  who?: string
  close: boolean
  /** How long its moves last, in ms: it then rests `REST` after each, and its box says `--beat` (stage.scss). */
  pace?: number
  layered: boolean
  /** The stage's element: what tells whether the scene is on screen. */
  stage: () => HTMLElement | undefined
  /** It takes over from another scene. */
  enter: boolean
  /** Above 0, giving way: frozen on its beat until it has faded. A new number starts the fade again. */
  leaving: number
}>()
const emit = defineEmits<{ gone: [] }>()
const box = ref<HTMLElement>()
const { clock, go } = useBeats(
  { get beats() { return props.beats }, get rest() { return props.rest }, get frozen() { return props.leaving > 0 }, get pace() { return props.pace ? props.pace + REST : undefined } },
  toRef(() => props.stage()),
)
provide(CLOCK, clock)
provide(WHO, computed(() => props.who))
// With people, the pause button shows the chosen one's picture: a gesture stopped half way says nothing.
watch(paused, (value) => value && props.who && !props.leaving && go(props.rest), { immediate: true })
/** How much of it shows, from 0 to 1. */
const seen = () => (box.value ? Number(getComputedStyle(box.value).opacity) : 1)
defineExpose({ seen })

onMounted(() => {
  if (props.enter) box.value?.animate([{ opacity: 0 }, { opacity: 1 }], FADE)
})
watch(
  () => props.leaving,
  (leaving) => {
    const el = box.value
    if (!leaving || !el) return
    // From where it is: it may not have finished fading.
    const from = seen()
    el.getAnimations().forEach((animation) => animation.cancel())
    el.animate([{ opacity: from }, { opacity: 0 }], { duration: FADE, fill: 'forwards' }).onfinish = () => emit('gone')
  },
  // The scene that enters starts in the same frame.
  { flush: 'post' },
)
</script>
