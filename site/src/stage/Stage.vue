<!-- A wide animated scene of the public page: 1000 × 520 units, played while it is on screen. -->
<template>
  <div ref="root" v-parallax="'stage'" class="d-stage" :class="{ 'd-stage--close': room || close }" aria-hidden="true">
    <div class="s-stage" :class="{ 's-stage--still': still }">
      <Take v-for="t in takes" :key="t.key" :ref="(el) => keep(t.key, el)" v-bind="t.shown" :layered="!!layered || !!pace" :stage="element"
        @gone="drop(t.key)" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch, type Component } from 'vue'
import { still, stopped } from './beats'
import { vParallax } from './motion'
import { loading } from './score'
import Take from './Take.vue'

const props = defineProps<{
  scene: Component
  beats: string[]
  rest: string
  close?: boolean
  who?: string
  /** How long the scene's moves last, in ms, when it has a rhythm of its own. */
  pace?: number
  /** The scene can change: each one is then drawn in a box of its own. */
  layered?: boolean
  /** One of the scenes is `close`: the stage keeps the height it takes, so that a change moves nothing. */
  room?: boolean
  /** Scenes to fetch before they are asked for. */
  ahead?: Component[]
}>()
const root = ref<HTMLElement>()
const element = () => root.value

const shot = () => ({ scene: props.scene, beats: props.beats, rest: props.rest, who: props.who, close: !!props.close, pace: props.pace })
type Shown = ReturnType<typeof shot> & { enter: boolean; leaving: number }
// The last one is current; before it, at most the one that is fading.
const takes = shallowRef<{ key: number; shown: Shown }[]>([{ key: 0, shown: { ...shot(), enter: false, leaving: 0 } }])
const current = () => takes.value[takes.value.length - 1]!

const players = new Map<number, InstanceType<typeof Take>>()
function keep(key: number, el: unknown) {
  if (el) players.set(key, el as InstanceType<typeof Take>)
  else players.delete(key)
}

let change = 0
watch(
  () => [props.scene, props.beats, props.rest, props.who, props.close, props.pace],
  async () => {
    const mine = ++change
    const next = shot()
    // Same scene, another score: it stays mounted.
    if (next.scene === current().shown.scene) {
      takes.value = [...takes.value.slice(0, -1), { key: current().key, shown: { ...current().shown, ...next } }]
      return
    }
    const load = loading(next.scene)
    if (load) {
      // The one shown plays on. A chunk that does not come leaves it there.
      try {
        await load()
      } catch {
        return
      }
      if (mine !== change) return
    }
    const fade = !stopped.value
    const coming = { key: current().key + 1, shown: { ...next, enter: fade, leaving: 0 } }
    if (!fade) return void (takes.value = [coming])
    const { key, shown } = mostSeen()
    takes.value = [{ key, shown: { ...shown, leaving: mine } }, coming]
  },
)
/** The one to fade out. In the middle of a fade it may still be the one leaving: two are mounted at most. */
function mostSeen() {
  const [under, over = under] = takes.value
  if (under === over) return under!
  const top = players.get(over!.key)!.seen()
  return players.get(under!.key)!.seen() * (1 - top) > top ? under! : over!
}
const drop = (key: number) => (takes.value = takes.value.filter((t) => t.key !== key))
watch(stopped, (value) => value && (takes.value = [current()]))

// The other people's scenes are fetched when the stage comes near the window.
let near: IntersectionObserver | undefined
onMounted(() => {
  if (!props.ahead?.some(loading)) return
  near = new IntersectionObserver(
    ([entry]) => {
      if (!entry!.isIntersecting) return
      near!.disconnect()
      for (const scene of props.ahead!) void loading(scene)?.().catch(() => undefined)
    },
    { rootMargin: '100% 0px' },
  )
  near.observe(root.value!)
})
onBeforeUnmount(() => {
  change++
  near?.disconnect()
})
</script>
