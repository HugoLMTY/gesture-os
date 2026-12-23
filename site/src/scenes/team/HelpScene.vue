<!-- At the help desk. Left, Jade's screen, which mirrors the customer's; right, large, the customer's phone. Jade's
     pointer shows the field on it, the customer's own finger does the rest. Everything sits between 140 and 860, for
     a phone that crops the sides. -->
<template>
  <!-- The desk, and the mouse that moves the pointer over there. -->
  <svg class="s-o d-pr-desk d-z1 d-scenery" viewBox="0 0 340 130" :style="at(140, 350, 340, 130)">
    <path class="d-pr-wood" d="M22 62v62M318 62v62" />
    <rect class="d-pr-wood" x="4" y="48" width="332" height="14" rx="5" />
    <path class="d-pr-metal" d="M136 2h36l6 40h-48z" />
    <rect class="d-pr-metal" x="106" y="40" width="96" height="9" rx="4" />
  </svg>
  <div class="s-o d-pr-mouse d-z2 d-scenery" :style="at(mouse[0], mouse[1], 30, 20)" />
  <div class="s-o d-tv d-pr-monitor d-z1 d-scenery" :style="at(152, 112, 300, 244)">
    <div class="s-o d-pr-mirror"><HelpForm /></div>
    <div class="s-o d-pr-call" :style="at(168, 20, 116, 210)">
      <i class="d-pr-face">N</i>
      <b>Noa</b>
      <span><i />{{ fr ? 'en ligne' : 'online' }}</span>
      <i class="s-ln" style="width: 100%" />
      <i class="s-ln" style="width: 72%" />
      <i class="s-ln" style="width: 86%" />
    </div>
  </div>
  <!-- A headset on the corner of the screen: a help desk. -->
  <svg class="s-o d-pr-headset d-z2 d-scenery" viewBox="0 0 90 90" :style="at(392, 70, 70, 70, { turn: 14 })">
    <path class="band" d="M16 52V40a29 29 0 0 1 58 0v12" />
    <rect x="8" y="46" width="18" height="30" rx="8" />
    <rect x="64" y="46" width="18" height="30" rx="8" />
    <path class="mic" d="M73 76q-3 10-22 10" />
    <circle cx="48" cy="86" r="4" />
  </svg>
  <div class="s-o d-pr-tag d-z2 d-scenery" :style="at(196, 438)">Jade · {{ fr ? 'support' : 'help desk' }}</div>
  <!-- The line between the two screens. -->
  <svg class="s-o d-pr-link d-z2 d-scenery" :class="{ on: span('find'), march: span('find') && !stopped }" viewBox="0 0 108 60" :style="at(454, 170, 108, 60)">
    <path d="M4 40Q54 4 104 40" />
  </svg>
  <div class="s-o d-phone d-pr-client d-z3 d-scenery" :style="at(564, 12, 286, 496)">
    <HelpForm />
    <!-- The customer's finger: hesitates, then only has to tap. -->
    <Pointer class="d-pr-finger" :class="{ 'd-pr-lost': is('stuck') }" touch :x="finger[0]" :y="finger[1]" :down="is('tap')" />
  </div>
  <div class="s-o d-pr-lostmark d-z4" :style="at(810, 14, 46, 46, { show: is('stuck', 'find'), scale: is('stuck') ? 1.1 : 0.8 })">?</div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at, stopped } from '../../stage/beats'
import Pointer from '../../stage/Pointer.vue'
import { useScene } from '../../stage/scene'
import HelpForm from './HelpForm.vue'

const { is, span, fr } = useScene()
type Point = [number, number]
const finger = computed<Point>(() =>
  is('stuck') ? [176, 236] : is('find') ? [132, 362] : is('word') ? [104, 362] : is('tap') ? [170, 236] : [78, 408],
)
const mouse = computed<Point>(() => (is('stuck') ? [392, 376] : is('done') ? [424, 379] : [412, 372]))
</script>
