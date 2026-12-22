<!-- Teardown, 3D view. Two bare hands pull the model apart, then one of them turns it. -->
<template>
  <AppWindow class="s-o" :style="at(...box)" :project="fr ? 'Lunettes' : 'Glasses'" :view="2" :dock="['views', 'apart', 'holders', 'xray', 'wires']" :active="is('whole', 'grab') ? 'views' : 'apart'">
    <Set v-model:marks="marks" :build="apart" :beat="beat" />
  </AppWindow>
  <div v-for="l in labels" :key="l[0]" class="s-o d-tag" :style="at(...spot(l[0], l[1], l[2]), undefined, undefined, { show: is('show') })">{{ l[3] }}</div>
  <Hand :x="left" :y="is('turn', 'look') ? 330 : is('grab') ? 150 : 200" :pinch="is('grab', 'spread')" :size="200" mirror :show="!is('turn', 'look')" />
  <Hand :x="right" :y="is('drag') ? 230 : is('grab') ? 150 : 200" :pinch="is('grab', 'spread', 'drag', 'turn')" :size="200" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import Hand from '../../stage/Hand.vue'
import AppWindow from './AppWindow.vue'
import { useMarks } from './marks'
import { apart } from './sets'
import Set from './three/Set.vue'

const { is, beat, fr } = useScene()
const box: [number, number, number, number] = [150, 6, 700, 430]
const { marks, spot } = useMarks(box)
const left = computed(() => (is('whole') ? 200 : is('grab') ? 220 : 110))
const right = computed(() => (is('whole') ? 600 : is('grab') ? 590 : is('drag') ? 380 : is('turn', 'look') ? 640 : 690))
const labels = computed<[string, number, number, string][]>(() =>
  fr.value ? [['front', -80, 34, '4,90 € à la station-service'], ['arm', -190, -34, 'Il y a de la place, là']] : [['front', -80, 34, '€4.90 at the petrol station'], ['arm', -190, -34, 'There’s room in there']],
)
</script>
