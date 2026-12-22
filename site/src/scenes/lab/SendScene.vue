<!-- The circuit is pushed off the tablet. On the phone, it stands on the real table. -->
<template>
  <AppWindow class="s-o" :style="at(150, 66, 440, 300)" small :view="2" :dock="['views', 'apart', 'xray', 'wires']" active="xray">
    <p class="s-o l-sent" :style="at(0, 130, 440, undefined, { show: here })">{{ fr ? 'Envoyé sur le téléphone' : 'Sent to the phone' }}</p>
    <div class="s-o l-fill" :style="at(0, 0, 440, 300, { show: !sent })"><Set :build="xray" beat="" /></div>
    <i class="s-o s-glow" :style="at(428, 20, 12, 260, { show: is('carry', 'cross') })" /><i class="s-o s-wave" :class="{ on: is('cross') }" :style="at(434, 150, 0, 0)" />
  </AppWindow>
  <div class="s-o d-phone l-phone" :style="at(phone[0], phone[1], 200, 400, { turn: phone[2] })">
    <div class="s-notes s-idle"><i v-for="w in [50, 90, 76, 84, 60]" :key="w" class="s-ln" :style="{ width: `${w}%` }" /></div>
    <div class="s-o l-fill" :style="at(0, 0, 200, 400, { show: here })">
      <Set :build="reality" :beat="beat" />
      <b class="l-chip l-real">{{ fr ? 'Taille réelle' : 'Life size' }}</b><i class="l-shutter" />
    </div>
    <i class="s-o s-glow" :style="at(-4, 20, 14, 360, { show: is('carry', 'cross') })" /><i class="s-o s-wave" :class="{ on: is('cross') }" :style="at(0, 200, 0, 0)" />
  </div>
  <div class="s-o s-carry l-card" :style="card"><Set :build="xray" beat="" picture /></div>
  <Pointer touch :x="finger[0]" :y="finger[1]" :down="is('grab', 'carry', 'cross')" :show="!is('place', 'walk', 'near')" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'
import Pointer from '../../stage/Pointer.vue'
import { useScene } from '../../stage/scene'
import AppWindow from './AppWindow.vue'
import { reality, xray } from './sets'
import Set from './three/Set.vue'

const { is, span, beat, fr } = useScene()
const sent = computed(() => span('cross'))
const here = computed(() => span('arrive'))
const phone = computed(() => (is('walk') ? [630, 30, -5] : is('near') ? [610, 46, -7] : [650, 26, 0]) as [number, number, number])
const card = computed(() => {
  if (is('grab')) return at(290, 150, 190, 130, { turn: -3 })
  if (is('carry')) return at(440, 150, 190, 130, { turn: 3 })
  if (is('cross')) return at(630, 160, 190, 130, { turn: 4, scale: 0.9 })
  return at(is('plan') ? 270 : 655, 150, 190, 130, { show: false })
})
const finger = computed<[number, number]>(() => (is('plan') ? [420, 330] : is('grab') ? [390, 220] : is('carry') ? [545, 220] : is('cross') ? [725, 228] : [760, 330]))
</script>
