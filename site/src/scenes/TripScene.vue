<template>
  <div class="s-o d-tablet d-z2 d-held" style="--cx: 260; --cy: 230; --turn: 1.2" :style="at(60, 90, 400, 280)">
    <div class="s-notes s-idle"><i v-for="w in [40, 88, 70, 80]" :key="w" class="s-ln" :style="{ width: `${w}%` }" /></div>
    <div class="s-o d-trip" :style="at(0, 0, 400, 280, { show: !sent, scale: sent ? 0.95 : 1 })"><Trip :fr="fr" /></div>
    <i class="s-o s-glow" :style="at(386, 20, 14, 240, { show: is('carry', 'cross') })" />
    <i class="s-o s-wave" :class="{ on: is('cross') }" :style="at(394, 140, 0, 0)" />
  </div>
  <div class="s-o d-phone d-z3 d-held" style="--cx: 735; --cy: 235; --turn: -1.2" :style="at(640, 60, 190, 350)">
    <div class="s-notes s-idle"><i v-for="w in [50, 90, 76, 84, 60]" :key="w" class="s-ln" :style="{ width: `${w}%` }" /></div>
    <div class="s-o d-trip d-trip--tall" :style="at(sent ? 0 : -40, 0, 190, 350, { show: is('arrive', 'go'), scale: is('arrive', 'go') ? 1 : 0.6 })"><Trip :fr="fr" /></div>
    <i class="s-o s-glow" :style="at(-4, 20, 14, 310, { show: is('carry', 'cross') })" />
    <i class="s-o s-wave" :class="{ on: is('cross') }" :style="at(0, 170, 0, 0)" />
  </div>
  <div class="s-o s-carry d-zm" :style="card"><Trip :fr="fr" /></div>
  <Pointer class="d-zm" touch :x="finger[0]" :y="finger[1]" :down="is('grab', 'carry', 'cross')" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import Pointer from '../stage/Pointer.vue'
import { at } from '../stage/beats'
import { useScene } from '../stage/scene'
import Trip from '../stage/Trip.vue'

const { is, span, fr } = useScene()
const sent = computed(() => span('cross'))
const card = computed(() => {
  if (is('grab')) return at(230, 170, 180, 126, { turn: -3 })
  if (is('carry')) return at(400, 170, 180, 126, { turn: 3 })
  if (is('cross')) return at(610, 170, 180, 126, { turn: 4, scale: 0.9 })
  return at(is('plan') ? 180 : 646, 170, 180, 126, { show: false })
})
const finger = computed<[number, number]>(() => (is('plan') ? [330, 300] : is('grab') ? [330, 240] : is('carry') ? [500, 240] : is('cross') ? [700, 236] : [560, 420]))
</script>
