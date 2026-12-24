<!-- The circuit is held on the tablet, pushed over its edge to the phone, and stands on the real table: the phone goes
     around, it stays put. -->
<template>
  <!-- The desk, and the foot of the tablet. -->
  <div class="s-o l-send-desk d-z1" :style="at(-200, 440, 1400, 100)" />
  <div class="s-o l-send-stand d-z2" :style="at(302, 376, 116, 74)" />

  <!-- The tablet: Teardown, in X-ray. -->
  <AppWindow class="s-o d-z2 l-send-tablet" :style="at(150, 72, 420, 310)" :project="fr ? 'Lunettes' : 'Glasses'" :view="2" :dock="['views', 'apart', 'xray']" active="xray">
    <div class="l-send-view" :class="{ faded: gone }"><Set :build="xray" beat="" /></div>
    <p class="l-send-sent" :class="{ on: span('place', 'near') }"><b><Smartphone />{{ fr ? 'Envoyé sur le téléphone' : 'Sent to the phone' }}</b></p>
  </AppWindow>

  <!-- The phone: its camera on the table, the whole time. -->
  <i class="s-o l-send-shadow d-z2" :style="at(phone[0] + 6, 492, 220, 18)" />
  <div class="s-o d-phone l-phone l-send-phone d-z3" :style="at(phone[0], phone[1], 232, 460, { turn: phone[2] })">
    <Set :build="reality" :beat="beat" />
    <span class="l-send-life" :class="{ on: span('place', 'near') }">{{ fr ? 'Taille réelle' : 'Life size' }}</span>
    <i class="l-send-bump" :class="{ on: is('place') }" />
  </div>

  <!-- Which way the phone goes. -->
  <svg class="s-o l-send-turn d-z3" viewBox="0 0 60 120" :style="at(558, 384, 40, 80, { show: is('walk') })"><path d="M50 8C16 26 8 70 22 104M8 92l15 14 8-20" /></svg>

  <!-- The two edges it goes through, and the rings as it passes. -->
  <i class="s-o s-glow l-send-edge d-z2" :style="at(568, 102, 9, 250, { show: span('drag', 'cross') || is('back') })" />
  <i class="s-o s-glow l-send-edge l-send-edge--answer d-z3" :style="at(605, 102, 9, 250, { show: span('drag', 'cross') || is('back') })" />
  <i class="s-o s-wave l-send-wave d-z2" :class="{ on: is('cross', 'back') }" :style="at(573, 222, 0, 0)" />
  <i class="s-o s-wave l-send-wave l-send-wave--in d-z3" :class="{ on: is('cross', 'back') }" :style="at(610, 222, 0, 0)" />

  <!-- The view, in hand. -->
  <div class="s-o l-send-card d-z3" :class="{ up: is('lift', 'drag', 'cross'), home: is('press') }" :style="card">
    <Set :build="xray" beat="" picture />
  </div>

  <div v-for="n in 3" :key="n" class="s-o l-send-trail d-z3" :class="`l-send-trail--${n}`" :style="at(finger[0], finger[1], 0, 0, { show: is('drag', 'cross', 'back') })"><i /></div>
  <div class="s-o l-send-hold d-z2" :class="{ on: is('press') }" :style="at(354, 222, 0, 0, { show: is('press') })">
    <svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" /></svg>
  </div>
  <div class="s-o l-send-tap d-z2" :class="{ on: is('lift') }" :style="at(366, 214, 0, 0)"><i /><i /></div>
  <Pointer class="l-send-finger d-z3" touch :x="finger[0]" :y="finger[1]" :down="is('press', 'lift', 'drag', 'cross', 'back')" :show="!is('place', 'walk', 'near')" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Smartphone } from '@lucide/vue'
import { at } from '../../stage/beats'
import Pointer from '../../stage/Pointer.vue'
import { useScene } from '../../stage/scene'
import AppWindow from './AppWindow.vue'
import { xray } from './sets'
import { reality } from './sets/send'
import Set from './three/Set.vue'

const { is, span, beat, fr } = useScene()
// The view has left the tablet.
const gone = computed(() => span('lift'))

const PHONE: Record<string, [number, number, number]> = { walk: [600, 40, -5], near: [612, 22, 5] }
const phone = computed(() => PHONE[beat.value] ?? ([610, 28, 0] as [number, number, number]))

// The card is 220 × 160, placed by its middle. Over the tablet's view it looks like a part of it.
const held = (x: number, y: number, scale: number, turn = 0, show = true) => at(x - 110, y - 80, 220, 160, { scale, turn, show })
const card = computed(() => {
  if (is('lift')) return held(366, 214, 1.2, -4)
  if (is('drag')) return held(486, 214, 1, 5)
  if (is('cross')) return held(608, 220, 0.95, 8)
  if (is('place', 'walk', 'near')) return held(726, 260, 0.5, 0, false)
  if (is('back')) return held(360, 226, 1.45)
  return held(360, 226, 1.45, 0, false)
})
const FINGER: Record<string, [number, number]> = { plan: [486, 306], press: [354, 222], lift: [366, 214], drag: [508, 206], cross: [640, 214], back: [362, 228] }
const finger = computed(() => FINGER[beat.value] ?? ([726, 260] as [number, number]))
</script>
