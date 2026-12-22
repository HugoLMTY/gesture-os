<!-- The board, and the case that closes around it. -->
<template>
  <Set v-model:marks="marks" :build="suit" :beat="beat" />
  <div class="s-o d-tag" :style="tag('gap', -60, 60, is('shell', 'lid'))">{{ fr ? '1,2 mm de jeu' : '1.2 mm to spare' }}</div>
  <div class="s-o d-tag on" :style="tag('done', -60, 60, is('print'))">{{ fr ? 'Ça tombe bien, c’est la bonne taille' : 'What luck, it’s the right size' }}</div>
</template>

<script setup lang="ts">
import { useScene } from '../../stage/scene'
import { useMarks } from './marks'
import { suit } from './sets'
import Set from './three/Set.vue'

const { is, beat, fr } = useScene()
const { marks, tag } = useMarks()
</script>
