<!-- An ordinary pair of glasses, pulled apart by two hands. -->
<template>
  <Set v-model:marks="marks" :build="apart" :beat="beat" />
  <div v-for="(l, i) in labels" :key="i" class="s-o d-tag" :style="tag(l[0], l[1], l[2], is('show'))">{{ l[3] }}</div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useScene } from '../../stage/scene'
import { apart } from './sets'
import { useMarks } from './marks'
import Set from './three/Set.vue'

const { is, beat, fr } = useScene()
const { marks, tag } = useMarks()
const labels = computed<[string, number, number, string][]>(() =>
  fr.value
    ? [['front', -130, 70, '4,90 € à la station-service'], ['arm', -250, -30, 'Il y a de la place, là'], ['screw', -60, -50, 'Vis à ne pas perdre']]
    : [['front', -130, 70, '€4.90 at the petrol station'], ['arm', -250, -30, 'There’s room in there'], ['screw', -60, -50, 'Screw not to lose']],
)
</script>
