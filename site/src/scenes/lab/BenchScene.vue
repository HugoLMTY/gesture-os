<template>
  <Set v-model:marks="marks" :build="bench" :beat="beat" />
  <div class="s-o d-tag d-tag--bad" :style="tag('wire', -190, 10, is('warn', 'grab'))">{{ fr ? 'Il manque la masse' : 'Ground is missing' }}</div>
  <div class="s-o d-tag on" :style="tag('lamp', 40, -20, is('light', 'admire'))">{{ fr ? 'Câblage vérifié' : 'Wiring checked' }}</div>
</template>

<script setup lang="ts">
import { useScene } from '../../stage/scene'
import { useMarks } from './marks'
import { bench } from './sets'
import Set from './three/Set.vue'

const { is, beat, fr } = useScene()
const { marks, tag } = useMarks()
</script>
