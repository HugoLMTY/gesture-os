<!-- Two small screens linked in this page. Everything on them comes from the published packages. -->
<template>
  <div ref="root" class="c-walls">
    <Screen :link="link.screens.living" other="kitchen" />
    <Screen :link="link.screens.kitchen" other="living" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, onUnmounted, ref, watch } from 'vue'
import { locale } from '../shell/prefs'
import { linkScreens, NOTE_PLACE } from './walls/link'
import { SCREEN_NAMES } from './walls/page'
import Screen from './walls/Screen.vue'

const link = linkScreens(locale.value)

const FIRST = { en: 'We are out of milk and bread, can you let the kitchen know?', fr: 'Il n’y a plus de lait ni de pain, vous pouvez prévenir la cuisine ?' }
const first = link.screens.living.notes.create({ text: FIRST[locale.value], at: NOTE_PLACE })!

watch(locale, (now, before) => {
  for (const screen of Object.values(link.screens)) {
    screen.transport.update({ name: SCREEN_NAMES[screen.id][now] })
    // The first note follows the language until someone writes on it.
    if (screen.notes.get(first.id)?.text === FIRST[before]) screen.notes.edit(first.id, { text: FIRST[now] })
  }
})

// The shared edge follows the layout: left and right side by side, top and bottom when stacked.
const root = ref<HTMLElement>()
let observer: ResizeObserver | undefined
let stacked: boolean | undefined
onMounted(() => {
  observer = new ResizeObserver(() => {
    const [a, b] = [...root.value!.children] as HTMLElement[]
    const now = b!.offsetTop >= a!.offsetTop + a!.offsetHeight
    if (now !== stacked) link.arrange((stacked = now))
  })
  observer.observe(root.value!)
})
onBeforeUnmount(() => observer?.disconnect())
// After the screens: their components let go of the link first.
onUnmounted(link.destroy)
</script>
