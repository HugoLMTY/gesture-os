<!-- The finished pair. Everything it does is blacked out. -->
<template>
  <Set v-model:marks="marks" :build="reveal" :beat="beat" />
  <div v-for="t in TAGS" :key="t[0]" class="s-o d-tag" :style="tag(t[0], t[1], t[2], is('tags'))"><i class="d-ink" :style="{ width: `calc(var(--u) * ${t[3]})` }" /></div>
</template>

<script setup lang="ts">
import { useScene } from '../../stage/scene'
import { useMarks } from './marks'
import { reveal } from './sets'
import Set from './three/Set.vue'

const { is, beat } = useScene()
const { marks, tag } = useMarks()
const TAGS: [string, number, number, number][] = [['a', -120, -74, 130], ['b', -50, -96, 90], ['c', -70, 120, 160]]
</script>
