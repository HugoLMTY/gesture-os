<template>
  <div class="s-o d-tablet d-tablet--lab" :style="at(60, 90, 400, 280)">
    <div class="s-notes s-idle"><i v-for="w in [40, 88, 70, 80]" :key="w" class="s-ln" :style="{ width: `${w}%` }" /></div>
    <div class="s-o d-tablet--lab" :style="at(0, 0, 400, 280, { show: !sent })"><Gadget class="s-o" :style="at(90, 50, 220, 165)" /></div>
    <i class="s-o s-glow" :style="at(386, 20, 14, 240, { show: is('carry', 'cross') })" /><i class="s-o s-wave" :class="{ on: is('cross') }" :style="at(394, 140, 0, 0)" />
  </div>
  <div class="s-o d-phone d-tablet--lab" :style="at(640, 130, 170, 320)">
    <div class="s-o d-takeoff" :class="{ on: is('fly', 'follow') }" :style="at(25, 100, 120, 120, { show: is('arrive', 'fly', 'follow') })">{{ fr ? 'Voler' : 'Fly' }}</div>
    <i class="s-o s-glow" :style="at(-4, 20, 14, 280, { show: is('carry', 'cross') })" /><i class="s-o s-wave" :class="{ on: is('cross') }" :style="at(0, 160, 0, 0)" />
  </div>
  <div class="s-o s-carry d-tablet--lab" :style="card"><Gadget /></div>
  <Gadget class="s-o" :lit="is('fly', 'follow')" fly :style="at(is('follow') ? 330 : 625, is('follow') ? -20 : is('fly') ? -34 : 60, 200, 150, { show: is('fly', 'follow'), turn: is('follow') ? -7 : 0 })" />
  <Pointer touch :x="finger[0]" :y="finger[1]" :down="is('grab', 'carry', 'cross', 'fly')" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import Pointer from '../../stage/Pointer.vue'
import Gadget from './Gadget.vue'

const { is, span, fr } = useScene()
const sent = computed(() => span('cross'))
const card = computed(() => {
  if (is('grab')) return at(230, 170, 180, 126, { turn: -3 })
  if (is('carry')) return at(400, 170, 180, 126, { turn: 3 })
  if (is('cross')) return at(610, 190, 180, 126, { turn: 4, scale: 0.9 })
  return at(is('plan') ? 180 : 636, 190, 180, 126, { show: false })
})
const finger = computed<[number, number]>(() => (is('plan') ? [330, 300] : is('grab') ? [330, 240] : is('carry') ? [500, 240] : is('cross') ? [700, 256] : [752, 342]))
</script>
