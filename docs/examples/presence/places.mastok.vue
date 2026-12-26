<script setup lang="ts">
import { onMounted, onUnmounted, useTemplateRef } from 'vue'
import { attachCanvas, createPlaces, type Presence } from 'gesture-os/presence'
import { MPresence, MPresenceAvatars } from 'mastok/presence'
// ---8<---
const props = defineProps<{ presence: Presence }>()
const places = createPlaces({ presence: props.presence })
const view3d = places.canvas('view3d')

const el = useTemplateRef('el')
let detach = () => {}
onMounted(() => { if (el.value) detach = attachCanvas(el.value, view3d) })   // no usePresencePointer as well
onUnmounted(() => { detach(); places.destroy() })
</script>

<template>
  <MPresenceAvatars :presence="props.presence" :canvas="view3d" />     <!-- only the people who show it -->
  <div ref="el" style="position: relative; height: 400px">
    <MPresence :presence="props.presence" :canvas="view3d" />          <!-- only their cursors -->
  </div>
</template>
