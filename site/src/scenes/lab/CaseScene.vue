<!-- Foundry. The mouse pulls the case until the board fits, closes it, and it gets printed. -->
<template>
  <AppWindow class="s-o" :style="at(...box)" foundry :dock="['views', 'apart', 'cut', 'xray', 'open', 'plates']" :active="is('print') ? 'plates' : is('close') ? 'open' : 'xray'">
    <Set v-model:marks="marks" :build="suit" :beat="beat" />
    <p class="s-o l-chip l-size" :style="at(228, 58)"><Ruler />{{ long ? 148 : 104 }} × 14 × 9 mm<span>{{ long ? 7 : 5 }} g PETG</span></p>
    <div class="s-o l-panel" :style="at(496, 100, 192)">
      <p class="l-panel__top"><Layers />{{ fr ? 'Pièces' : 'Parts' }}</p>
      <p v-for="p in parts" :key="p[0]" class="l-panel__part"><i><Check /></i>{{ p[0] }}<span>{{ p[1] }}</span></p>
      <p class="l-panel__line" :class="long ? 'good' : 'warn'"><component :is="long ? Check : TriangleAlert" />{{ message }}</p>
    </div>
  </AppWindow>
  <Pointer class="l-live" :x="mouse[0]" :y="mouse[1]" :down="is('grab', 'fit', 'close', 'print')" color="#f4f5f5" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Check, Layers, Ruler, TriangleAlert } from '@lucide/vue'
import { at } from '../../stage/beats'
import Pointer from '../../stage/Pointer.vue'
import { useScene } from '../../stage/scene'
import AppWindow from './AppWindow.vue'
import { useMarks } from './marks'
import { suit } from './sets'
import Set from './three/Set.vue'

const { is, beat, fr } = useScene()
const box: [number, number, number, number] = [150, 6, 700, 430]
const { marks, spot } = useMarks(box)
const long = computed(() => !is('short', 'grab'))
const mouse = computed(() => spot('tip'))
const parts = computed(() => (fr.value ? [['Coque', '4 g'], ['Couvercle', '3 g'], ['Vis M2 × 6', '×2']] : [['Shell', '4 g'], ['Lid', '3 g'], ['M2 × 6 screw', '×2']]))
const message = computed(() => {
  if (is('print')) return fr.value ? 'Impression en cours…' : 'Printing…'
  if (long.value) return fr.value ? 'Tout rentre, avec 0,3 mm de jeu.' : 'Everything fits, 0.3 mm to spare.'
  return fr.value ? 'La carte dépasse de 8 mm.' : 'The board sticks out by 8 mm.'
})
</script>
