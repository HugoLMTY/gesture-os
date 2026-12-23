<!-- On the building site. Left, a phone in a gloved hand against a wall going up; right, the same plan on a screen at
     the office. Everything sits between 140 and 860, for a phone that crops the sides. -->
<template>
  <!-- The site: courses of bricks, not finished, a hard hat left on them. -->
  <svg class="s-o d-pr-bricks d-z1 d-scenery" viewBox="0 0 340 300" :style="at(140, 220, 340, 300)">
    <rect v-for="(b, k) in BRICKS" :key="k" :x="b[0]" :y="b[1]" :width="b[2]" height="27" rx="3" />
  </svg>
  <svg class="s-o d-pr-hat d-z2 d-scenery" viewBox="0 0 100 62" :style="at(146, 205, 92, 57, { turn: -6 })">
    <path d="M14 46a36 38 0 0 1 72 0z" />
    <path class="rib" d="M42 10h16v24H42z" />
    <rect x="3" y="44" width="94" height="12" rx="6" />
  </svg>
  <!-- The office: a desk, a lamp, a mug. -->
  <svg class="s-o d-pr-desk d-z1 d-scenery" viewBox="0 0 390 210" :style="at(478, 303, 378, 204)">
    <path class="d-pr-wood" d="M22 74v128M368 74v128" />
    <rect class="d-pr-wood" x="2" y="62" width="386" height="14" rx="5" />
    <path class="d-pr-metal" d="M164 8h36l6 48h-48z" />
    <rect class="d-pr-metal" x="134" y="54" width="96" height="9" rx="4" />
    <path class="d-pr-mug" d="M42 40h26v18a4 4 0 0 1-4 4H46a4 4 0 0 1-4-4zM68 44q11 0 8 9-2 5-8 3" />
  </svg>
  <div class="s-o d-pr-tag d-z2 d-scenery" :style="at(640, 394)">{{ fr ? 'Au bureau' : 'At the office' }}</div>
  <div class="s-o d-tv d-pr-office d-z2 d-scenery" :style="at(498, 42, 352, 272)">
    <div class="s-o" :style="at(8, 6, 250, 250)"><SitePlan office /></div>
    <div class="s-o d-pr-side" :style="at(270, 18, 66, 220)">
      <i class="d-pr-face d-pr-face--mina">M</i>
      <i class="d-pr-face d-pr-face--theo" :class="{ on: span('there') }">T</i>
      <i class="s-ln" style="width: 100%" />
      <i class="s-ln" style="width: 70%" />
      <i class="s-ln" style="width: 88%" />
    </div>
  </div>

  <!-- The hand that holds: the arm and the palm behind the phone, the fingers over its edge. -->
  <svg class="s-o d-pr-glove d-z3" viewBox="0 0 320 150" :style="at(140, 370, 320, 150)">
    <path class="sleeve" d="M4 149L22 92l84 34-7 23z" />
    <path class="stripe" d="M13 122l84 30" />
    <path class="glove" d="M22 96Q40 34 98 22l150 32q26 10 14 38-12 24-44 26l-112 10z" />
  </svg>
  <div class="s-o d-phone d-pr-held d-z3" :style="at(218, 30, 246, 452)">
    <header class="s-o d-pr-bar" :style="at(0, 0, 246, 58)"><b>{{ fr ? 'Appartement 3' : 'Flat 3' }}</b></header>
    <div class="s-o" :style="at(3, 66, 240, 240)"><SitePlan /></div>
    <div class="s-o d-pr-notes" :style="at(18, 352, 210, 80)">
      <i class="s-ln" style="width: 62%" />
      <i class="s-ln" style="width: 92%" />
      <i class="s-ln" style="width: 78%" />
    </div>
    <Pointer class="d-pr-finger" touch :x="finger[0]" :y="finger[1]" :down="is('press', 'there')" />
  </div>
  <svg class="s-o d-pr-glove d-z3" viewBox="0 0 320 150" :style="at(140, 370, 320, 150)">
    <path v-for="y in [24, 56, 88]" :key="y" class="glove" :d="`M58 ${y}h38a14 14 0 0 1 0 28H58z`" />
    <path class="glove" d="M262 78q-4-40 22-46 14 0 14 18l-4 44q-8 24-32 18z" />
  </svg>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'
import Pointer from '../../stage/Pointer.vue'
import { useScene } from '../../stage/scene'
import SitePlan from './SitePlan.vue'

const { is, span, fr } = useScene()
// Full courses, then fewer and fewer: [x, y, width].
const BRICKS = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((row) => {
  const end = [96, 96, 164, 228, 290, 340, 340, 340][row]!
  const list: [number, number, number][] = []
  for (let x = row % 2 ? -34 : 0; x < end; x += 68) list.push([Math.max(0, x), 30 + row * 31, Math.min(x + 64, end) - Math.max(0, x)])
  return list
})
// On the wall from `press` on: the plan is at (3, 66) in the phone, 240 wide for 200.
const finger = computed<[number, number]>(() => (is('plan') ? [164, 346] : [137, 264]))
</script>
