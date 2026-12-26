<!-- A widget is an application run in a tile: an embed, in an element of its own, beside the others. -->
<template>
  <div ref="el" class="c-widget"></div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { AppEmbed, Apps } from 'gesture-os/apps'
import type { HomeTile } from 'gesture-os/home'

/** `live`: the tile is on screen with nothing over it. Otherwise the application is paused. */
const props = defineProps<{ apps: Apps<any>; tile: HomeTile; live: boolean }>()

const el = ref<HTMLElement>()
let embed: AppEmbed | undefined
let resized: ResizeObserver | undefined

onMounted(() => {
  embed = props.apps.embed(props.tile.ref, props.tile.id, { role: 'widget' })
  embed.attach(el.value!)
  embed.setActive(props.live)
  // The application is told when its tile changes size: it reads `ctx.box()`, never the window.
  resized = new ResizeObserver(() => props.apps.resize(embed!.run))
  resized.observe(el.value!)
})
watch(() => props.live, (live) => embed?.setActive(live))
onBeforeUnmount(() => {
  resized?.disconnect()
  embed?.stop()
})
</script>
