<!-- A hand in the air throws a window from the wall to the screen on its right, then a gamepad takes over and sends it
     back. No mouse anywhere. -->
<template>
  <!-- The wall, with two windows that stay where they are -->
  <div class="s-o d-bs-screen d-bs-screen--wall d-z1" :class="{ 'd-bs-screen--got': is('s:home') }" :style="at(14, 24, 208, 140)">
    <div class="d-bs-still d-bs-still--a">
      <i /><i style="width: 70%" /><span class="d-bs-meter"><b /></span>
    </div>
    <div class="d-bs-still d-bs-still--b"><i /><i style="width: 55%" /><i style="width: 80%" /></div>
    <!-- Where the window comes back to -->
    <div class="d-bs-slot" :class="{ on: away }" />
  </div>

  <!-- The screen on its right, a little lower and nearer -->
  <div class="s-o d-bs-screen d-bs-screen--next d-z2" :class="{ 'd-bs-screen--got': is('s:land') }" :style="at(254, 80, 94, 70)">
    <span class="d-bs-live" />
    <div class="d-bs-rows"><i style="width: 46%" /><i style="width: 72%" /><i style="width: 60%" /></div>
  </div>

  <!-- Both facing edges light up before the window crosses -->
  <i class="s-o d-bs-glow d-z1" :style="at(220, 50, 5, 84, { show: crossing })" />
  <i class="s-o d-bs-glow d-z2" :style="at(251, 90, 5, 50, { show: crossing })" />
  <i class="s-o d-bs-ring d-z2" :class="{ on: is('s:fly', 's:home') }" :style="at(222, 84)" />
  <i class="s-o d-bs-ring d-z2" :class="{ on: is('s:land', 's:back'), late: is('s:back') }" :style="at(254, 112)" />

  <!-- The window that travels -->
  <div class="s-o d-bs-win d-z3" :class="{ 'd-bs-win--up': lifted, 'd-bs-win--land': is('s:land', 's:pad', 's:home', 's:hover'), 'd-bs-win--press': is('s:press') }" :style="win">
    <span class="d-bs-trail left" :class="{ on: is('s:fly') }" />
    <span class="d-bs-trail right" :class="{ on: is('s:back') }" />
    <div class="d-bs-win__box">
      <div class="d-bs-win__bar"><i /><b /></div>
      <div class="d-bs-win__body">
        <svg viewBox="0 0 60 30" preserveAspectRatio="xMidYMid slice">
          <circle class="sun" cx="44" cy="9" r="5" />
          <path class="far" d="M-4 32L17 10l20 22z" />
          <path class="near" d="M18 32l20-16 26 16z" />
        </svg>
        <span class="d-bs-toggle" :class="{ on: span('s:press', 's:home') }" />
      </div>
    </div>
    <span class="d-bs-hover" :class="{ on: is('s:hover') }" />
    <span class="d-bs-focus" :class="{ on: is('s:pad', 's:press') }" />
  </div>

  <i class="s-o d-bs-ring d-bs-ring--pinch d-z4" :class="{ on: is('s:pinch') }" :style="at(106, 107)" />

  <Hand
    class="d-bs-hand d-z4"
    :class="{ 'd-bs-hand--idle': span('s:pad', 's:back') }"
    :x="hand[0]"
    :y="hand[1]"
    :turn="hand[2]"
    :size="92"
    :pinch="span('s:pinch', 's:wind')"
  />

  <!-- The gamepad that takes over -->
  <div class="s-o d-bs-pad d-z4" :style="at(260, padded ? (is('s:press') ? 164 : 154) : 196, 84, 52, { show: padded, turn: padded ? (is('s:back') ? -7 : is('s:press') ? -4 : 0) : 10 })">
    <div class="d-bs-pad__float">
      <svg viewBox="0 0 84 52">
        <path class="body" d="M22 6h40c11 0 17 11 19 27 2 13-9 19-16 10l-7-9H26l-7 9C12 52 1 46 3 33 5 17 11 6 22 6z" />
        <path class="cross" d="M18 17h6v-5h6v5h6v6h-6v5h-6v-5h-6z" transform="translate(-2 0)" />
        <circle class="well" cx="35" cy="30" r="7" />
        <g class="stick" :class="{ left: is('s:back') }"><circle cx="35" cy="30" r="5" /></g>
        <circle class="key" cx="60" cy="13" r="3.4" />
        <circle class="key" cx="53" cy="20" r="3.4" />
        <circle class="key" cx="67" cy="20" r="3.4" />
        <circle class="key key--a" :class="{ down: is('s:press') }" cx="60" cy="27" r="4" />
        <path class="flick" :class="{ on: is('s:back') }" d="M24 24q-4 6 0 12M19 22q-5 8 0 16" />
      </svg>
    </div>
  </div>
  <i class="s-o d-bs-ring d-bs-ring--key d-z4" :class="{ on: is('s:press') }" :style="at(320, 181)" />
</template>

<script lang="ts">
/** The beats of the scene, and the one shown when nothing may move: the window in the air between the two screens. */
export const score = {
  beats: ['s:hover', 's:pinch', 's:wind', 's:fly', 's:land', 's:pad', 's:press', 's:back', 's:home'],
  rest: 's:fly',
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'
import Hand from '../../stage/Hand.vue'
import { useScene } from '../../stage/scene'

const { is, span, beat } = useScene()
const crossing = computed(() => is('s:wind', 's:fly', 's:back'))
const lifted = computed(() => is('s:pinch', 's:wind', 's:fly', 's:back'))
const away = computed(() => span('s:pinch', 's:back'))
const padded = computed(() => span('s:pad', 's:home'))

const win = computed(() => {
  switch (beat.value) {
    case 's:pinch':
      return at(88, 44, 88, 60, { scale: 1.05, turn: -2 })
    case 's:wind':
      return at(54, 50, 88, 60, { scale: 1.02, turn: -9 })
    case 's:fly':
      return at(208, 48, 62, 43, { turn: 13 })
    case 's:land':
    case 's:pad':
      return at(265, 91, 72, 49)
    case 's:press':
      return at(262, 87, 78, 56)
    case 's:back':
      return at(192, 42, 66, 46, { turn: -13 })
    default:
      return at(88, 48, 88, 60)
  }
})

/** Where the hand is, and how it leans. */
const hand = computed<[number, number, number]>(() => {
  switch (beat.value) {
    case 's:hover':
      return [78, 90, 0]
    case 's:pinch':
      return [79, 78, -3]
    case 's:wind':
      return [46, 82, -14]
    case 's:fly':
      return [132, 82, 20]
    case 's:land':
      return [154, 90, 26]
    case 's:pad':
      return [44, 119, -8]
    case 's:press':
      return [66, 106, -2]
    case 's:back':
      return [76, 100, 4]
    default:
      return [54, 116, -4]
  }
})
</script>
