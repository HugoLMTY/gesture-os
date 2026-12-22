<!-- Teardown, the bench. A finger holds the loose wire, and drags it to its hole. -->
<template>
  <AppWindow class="s-o" :style="at(...box)" :project="fr ? 'Lunettes' : 'Glasses'" :view="1" :dock="['pick', 'wires', 'auto', 'pins', 'centre']" :active="is('grab', 'pull', 'plug') ? 'wires' : 'pick'">
    <Set v-model:marks="marks" :build="bench" :beat="beat" />
    <div class="s-o l-panel" :style="at(484, 128, 204)">
      <p class="l-panel__top"><ShieldCheck />Circuit</p>
      <p class="l-panel__tabs"><b class="on">{{ fr ? 'Vérifier' : 'Check' }}<em v-if="!done">1</em></b><span>{{ fr ? 'Essai' : 'Trial' }}</span><span>Code</span></p>
      <p class="l-panel__line" :class="done ? 'good' : 'warn'"><component :is="done ? Check : TriangleAlert" />{{ message }}</p>
    </div>
  </AppWindow>
  <i class="s-o l-hold" :class="{ on: is('grab') }" :style="at(...spot('tip'), 0, 0)" />
  <Pointer class="l-live" touch :x="spot('tip')[0]" :y="spot('tip')[1]" :down="is('grab', 'pull', 'plug')" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Check, ShieldCheck, TriangleAlert } from '@lucide/vue'
import { at } from '../../stage/beats'
import Pointer from '../../stage/Pointer.vue'
import { useScene } from '../../stage/scene'
import AppWindow from './AppWindow.vue'
import { useMarks } from './marks'
import { bench } from './sets'
import Set from './three/Set.vue'

const { is, beat, fr } = useScene()
const box: [number, number, number, number] = [150, 6, 700, 430]
const { marks, spot } = useMarks(box)
const done = computed(() => is('light', 'admire'))
const message = computed(() =>
  done.value ? (fr.value ? 'Tout est relié. La lampe s’allume.' : 'All connected. The light is on.') : fr.value ? 'Lampe : GND n’est pas relié à la masse.' : 'Lamp: GND is not connected to ground.',
)
</script>
