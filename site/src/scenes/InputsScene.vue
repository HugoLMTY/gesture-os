<template>
  <div class="s-o d-track" :style="at(90, 172, 820, 4)" />
  <i v-for="i in 5" :key="i" class="s-o d-slot" :class="{ on: i - 1 === n }" :style="at(90 + (i - 1) * 170, 96, 140, 156)" />
  <Win hot :title="fr ? 'Ma photo' : 'My photo'" class="s-lift" :style="at(90 + n * 170, 96, 140, 156)"><MapArt /></Win>
  <div v-for="(tool, i) in tools" :key="tool.name" class="s-o d-tool" :class="{ on: i === n }" :style="at(100 + i * 170, i === n ? 276 : 316, 120, 120)">
    <svg viewBox="0 0 48 48"><path :d="tool.art" /></svg><b>{{ tool.name }}</b>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import MapArt from '../stage/MapArt.vue'
import Win from '../stage/Win.vue'
import { at } from '../stage/beats'
import { useScene } from '../stage/scene'

const { is, fr } = useScene()
const n = computed(() => ['mouse', 'finger', 'pen', 'pad', 'hand'].findIndex((id) => is(id)))
const tools = computed(() => [
  { name: fr.value ? 'Souris' : 'Mouse', art: 'M24 5a12 12 0 0 1 12 12v14a12 12 0 0 1-24 0V17A12 12 0 0 1 24 5zM24 12v7' },
  { name: fr.value ? 'Doigt' : 'Finger', art: 'M19 26V9a4 4 0 0 1 8 0v13l9 2.500a4 4 0 0 1 3 4.500l-1.500 8A8 8 0 0 1 29.500 43H25a8 8 0 0 1-6-2.700L10.500 31a3.500 3.500 0 0 1 5-5L19 29M13 9a10 10 0 0 1 20 0' },
  { name: fr.value ? 'Stylet' : 'Pen', art: 'M8 40l3-11L33 7a4 4 0 0 1 6 0l2 2a4 4 0 0 1 0 6L19 37zM29 11l8 8M11 29l8 8' },
  { name: fr.value ? 'Manette' : 'Gamepad', art: 'M15 14h18a10 10 0 0 1 10 9l1.500 9a5 5 0 0 1-9 3.500L31 31H17l-4.500 4.500a5 5 0 0 1-9-3.500L5 23a10 10 0 0 1 10-9zM15 19v7M11.500 22.500h7M31 20h.1M35 25h.1' },
  { name: fr.value ? 'Main nue' : 'Bare hand', art: 'M14 27V13a3 3 0 0 1 6 0v9V8a3 3 0 0 1 6 0v14V10a3 3 0 0 1 6 0v13-8a3 3 0 0 1 6 0v15a13 13 0 0 1-24 7L7.500 27.500a3 3 0 0 1 5-3L14 27' },
])
</script>
