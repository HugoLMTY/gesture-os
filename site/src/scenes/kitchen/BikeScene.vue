<!-- A bike on its repair stand, and the guide on the wall: a sweep turns the step, a pinch held enlarges the part. -->
<template>
  <!-- The tools on their rail: what says "workshop" before anything moves. -->
  <svg class="s-o d-am-tools d-z1 d-scenery" viewBox="0 0 250 120" :style="at(160, 20, 250, 120)">
    <path class="d-am-rail" d="M4 14h242" />
    <path d="M34 14v14M34 28c-16 4-16 26-5 30v44a5 5 0 0 0 10 0V58c11-4 11-26-5-30v14" />
    <path d="M100 14v12M100 26a9 9 0 1 0 .1 0M96 43v64h-18" />
    <path d="M140 14v18M130 32h20v34h-20zM136 66v42h8V66" />
    <circle cx="205" cy="58" r="32" /><circle cx="205" cy="58" r="22" /><path d="M205 14v12" />
  </svg>

  <svg class="s-o d-am-floor d-z2 d-scenery" viewBox="0 0 710 14" :style="at(145, 490, 710, 14)"><path d="M6 7h698" /></svg>

  <svg class="s-o d-am-bike d-z2 d-scenery" viewBox="145 120 325 385" :style="at(145, 120, 325, 385)">
    <!-- the wheel -->
    <circle class="d-am-tyre" cx="265" cy="290" r="108" />
    <circle cx="265" cy="290" r="93" />
    <path class="d-am-spokes" d="M265 197v186M172 290h186M199 224l132 132M331 224L199 356M229 204l72 172M301 204l-72 172M179 254l172 72M351 254l-172 72" />
    <!-- the frame, held by the stand -->
    <path class="d-am-frame" d="M265 290L404 322M265 290L378 170M404 322L371 150" />
    <path class="d-am-saddle" d="M346 140h50c4 0 4 9-2 9h-30z" />
    <circle class="d-am-ring" cx="404" cy="322" r="31" /><circle class="d-am-part" cx="404" cy="322" r="23" /><path class="d-am-crank" d="M404 322l18 48h16" />
    <!-- chain and derailleur -->
    <path class="d-am-chain" d="M265 262L404 292M404 352L262 399C244 402 244 376 254 368L284 344C290 332 282 318 265 318" />
    <circle class="d-am-part" cx="265" cy="290" r="28" /><circle class="d-am-part" cx="265" cy="290" r="12" />
    <path class="d-am-cage" d="M268 302l8 42-18 39" />
    <circle class="d-am-part" cx="276" cy="344" r="13" />
    <circle class="d-am-part d-am-pulley-real" :class="{ on: onPulley }" cx="258" cy="385" r="15" />
    <circle class="d-am-bolt-real" :class="{ on: !onPulley }" cx="258" cy="385" r="5.5" />
    <!-- where the guide is -->
    <circle class="d-am-here" cx="258" cy="385" r="30" />
    <!-- the stand -->
    <path class="d-am-stand" d="M384 222h46M430 210v286M430 440l-34 56M430 440l34 56" />
    <rect class="d-am-clamp" x="372" y="208" width="30" height="30" rx="7" />
  </svg>

  <div class="s-o d-tv d-am-screen d-z1 d-scenery" :style="at(470, 56, 380, 300)">
    <svg viewBox="0 0 380 300">
      <text class="d-am-title" x="20" y="38">{{ fr ? 'Dérailleur' : 'Derailleur' }}</text>
      <text class="d-am-count" x="360" y="40" text-anchor="end">{{ step }} / 5</text>
      <rect v-for="n in 5" :key="n" class="d-am-seg" :class="{ on: n <= step }" :x="20 + (n - 1) * 69" y="52" width="64" height="6" rx="3" />

      <!-- exploded along one axle: plate, cap, wheel, cap, bolt -->
      <path class="d-am-axis" :class="{ away: grown }" d="M26 148h330" />
      <g class="d-am-bit" :class="{ faint: grown }" style="transform: translate(52px, 148px)">
        <path class="d-am-metal" d="M-14-56c14-8 28 2 28 14l-6 88c-2 16-28 16-30 0l-4-86c0-8 4-13 12-16z" /><circle cx="-1" cy="0" r="7" /><circle cx="-1" cy="-38" r="5" />
      </g>
      <g class="d-am-bit" :class="{ faint: grown }" :style="{ transform: `translate(${onPulley ? 106 : 112}px, 148px)` }">
        <ellipse class="d-am-metal" rx="9" ry="30" /><ellipse rx="3" ry="9" />
      </g>
      <g class="d-am-bit" :class="{ faint: grown }" :style="{ transform: `translate(${onPulley ? 270 : 237}px, 148px)` }">
        <ellipse class="d-am-metal" rx="9" ry="30" /><ellipse rx="3" ry="9" />
      </g>
      <g class="d-am-bit" :class="{ faint: grown, gone: onPulley && !grown }" :style="{ transform: onPulley ? 'translate(326px, 96px)' : 'translate(304px, 148px)' }">
        <g class="d-am-bolt" :class="{ on: !onPulley }">
          <path d="M-40-7h50v14h-50z" /><path class="d-am-thread" d="M-34-7l-4 14M-26-7l-4 14M-18-7l-4 14" />
          <path d="M10-22h20c5 0 8 4 8 8v28c0 4-3 8-8 8H10z" /><path d="M10-8h28M10 8h28" />
        </g>
      </g>
      <g class="d-am-bit d-am-pulley" :class="{ on: onPulley }" :style="{ transform: grown ? 'translate(122px, 148px) scale(1.5)' : `translate(${onPulley ? 188 : 172}px, 148px) scale(1)` }">
        <path :d="GEAR" /><circle r="30" /><circle class="d-am-hole" r="10" />
        <path d="M0-30v20M26 15L9 5M-26 15L-9 5" />
      </g>

      <rect class="d-am-strip" y="238" width="380" height="62" />
      <text class="d-am-do" :class="{ on: !grown && !onPulley }" x="190" y="277" text-anchor="middle">{{ fr ? 'Dévisser la vis' : 'Undo the bolt' }}</text>
      <text class="d-am-do" :class="{ on: !grown && onPulley }" x="190" y="277" text-anchor="middle">{{ fr ? 'Sortir le galet' : 'Pull the wheel off' }}</text>
      <text class="d-am-do" :class="{ on: grown }" x="190" y="277" text-anchor="middle">{{ fr ? 'Galet de dérailleur' : 'Jockey wheel' }}</text>
      <g class="d-am-torque" :class="{ on: grown }">
        <rect x="236" y="122" width="126" height="68" rx="14" />
        <text class="d-am-torque__label" x="299" y="145" text-anchor="middle">{{ fr ? 'Couple' : 'Torque' }}</text>
        <text class="d-am-torque__value" x="299" y="177" text-anchor="middle">5 N·m</text>
      </g>
    </svg>
  </div>
  <Camera :x="628" :y="22" :on="is('sweep', 'pinch', 'grow')" />

  <Trail :x="652" :y="371" :show="is('sweep')" />
  <div class="s-o d-press d-am-hold d-z4" :class="{ on: span('pinch', 'grow') }" :style="at(hand[0] + 13, hand[1] + 17, 90, 90, { show: span('pinch', 'grow') })">
    <svg viewBox="-50 -50 100 100"><circle r="42" pathLength="100" /></svg>
  </div>
  <Hand class="d-z4" :x="hand[0]" :y="hand[1]" :pinch="span('pinch', 'grow')" :size="200" :turn="is('sweep') ? -18 : 8" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import Hand from '../../stage/Hand.vue'
import Camera from './Camera.vue'
import Trail from './Trail.vue'

const { is, span, fr } = useScene()
const onPulley = computed(() => span('sweep', 'done'))
const grown = computed(() => is('grow'))
const step = computed(() => (onPulley.value ? 3 : 2))
const hand = computed<[number, number]>(() => {
  if (is('sweep')) return [545, 354]
  if (span('pinch', 'grow')) return [610, 362]
  return [690, 356]
})

// Eleven rounded teeth around the wheel.
const GEAR =
  Array.from({ length: 11 }, (_, i) => {
    const pt = (r: number, step: number) => {
      const a = ((i + step) / 11) * Math.PI * 2 - Math.PI / 2
      return `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`
    }
    return `${i ? 'L' : 'M'}${pt(43, 0)}L${pt(55, 0.22)}L${pt(55, 0.5)}L${pt(43, 0.72)}`
  }).join('') + 'Z'
</script>
