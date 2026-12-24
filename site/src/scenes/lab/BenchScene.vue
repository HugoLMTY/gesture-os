<!-- Teardown, the bench, on a tablet that stands on the workbench. A finger holds the loose wire and drags it to its hole.
     The same project is open on a phone beside it, as a diagram: the two always agree. -->
<template>
  <!-- The light of the lamp spills on the room. -->
  <i class="s-o l-bench-spill d-z1 d-scenery" :style="at(60, -40, 880, 560, { show: lit })" />

  <!-- The bench, its mat. -->
  <div class="s-o l-bench-top d-z2 d-scenery" :style="at(-100, 450, 1200, 100)"><i /></div>
  <i class="s-o l-bench-stand d-z2 d-scenery" :style="at(322, 444, 220, 24)" />

  <!-- The tablet. What lies on the 3D picture stays inside it, so that it moves with it. -->
  <div class="s-o l-bench-tablet d-z2 d-scenery" :style="at(...BOX)">
    <AppWindow class="l-bench-app" :project="fr ? 'Lunettes' : 'Glasses'" :view="1" :dock="['pick', 'wires', 'centre']" :active="span('hold', 'snap') ? 'wires' : 'pick'">
      <Set v-model:marks="marks" :build="benchStage" :beat="beat" />
      <!-- What the check says, and nothing else. -->
      <p class="l-bench-check" :class="{ good: done }">
        <span :class="{ off: done }"><TriangleAlert aria-hidden="true" />{{ fr ? 'Lampe : pas reliée à la masse' : 'Lamp: not connected to ground' }}</span>
        <span :class="{ off: !done }"><Check aria-hidden="true" />{{ fr ? 'Tout est relié' : 'All connected' }}</span>
      </p>
    </AppWindow>

    <!-- The press: a ring fills while the finger stays, then bursts as the wire comes off. -->
    <div class="s-o l-bench-follow l-bench-hold" :class="{ on: span('hold', 'lift'), full: is('lift') }" :style="at(...tip, 0, 0, { show: is('hold', 'lift') })">
      <svg viewBox="0 0 80 80"><circle class="track" cx="40" cy="40" r="33" /><circle class="fill" cx="40" cy="40" r="33" pathLength="100" /></svg>
      <i />
    </div>
    <div class="s-o l-bench-follow l-bench-tap" :class="{ on: is('snap') }" :style="at(...spot('hole'), 0, 0)"><i /><i /></div>
    <!-- Two sparks, drawn: the board is too white for light alone. -->
    <div class="s-o l-bench-follow l-bench-zap" :class="{ on: is('snap') }" :style="at(...spot('hole'), 0, 0)">
      <svg v-for="n in 2" :key="n" viewBox="-50 -50 100 100"><path d="M0-46 8-18 34-32 19-7 46 4 17 10 26 36 2 19-12 44-14 16-40 24-22 2-46-12-17-13-28-38-6-20Z" /></svg>
    </div>
    <div class="s-o l-bench-follow l-bench-hand" :class="{ down: span('hold', 'snap') }" :style="at(...tip, 0, 0, { show: span('warn', 'light') })">
      <svg viewBox="0 0 190 220">
        <g v-for="layer in ['edge', 'skin']" :key="layer" :class="layer">
          <path class="palm" d="M84 100 128 104 172 150 196 236 108 236 62 154Z" />
          <path class="index" d="M25 25 90 104" />
          <path d="M112 96 128 124" />
          <path d="M140 116 153 142" />
          <path d="M163 138 172 162" />
          <path d="M74 156 48 122" />
        </g>
        <path class="nail" d="M20 21 31 34" />
      </svg>
      <i />
    </div>
  </div>

  <!-- The same circuit as a diagram, on the phone: the board, the lamp, and the wire between them. -->
  <i class="s-o l-bench-foot d-z3 d-scenery" :style="at(746, 432, 96, 22)" />
  <div class="s-o d-phone l-bench-phone d-z3 d-scenery" :style="at(738, 176, 112, 256)">
    <div class="l-bench-plan" :class="{ bump: is('snap') }">
      <svg viewBox="0 0 100 170" aria-hidden="true">
        <path class="pins" d="M14 24H6M14 40H6M86 24h8M86 40h8" />
        <rect class="part" x="14" y="12" width="72" height="42" rx="7" />
        <rect class="chip" x="39" y="23" width="22" height="20" rx="3" />
        <path class="red" d="M28 54V132H34" />
        <path class="missing" :class="{ off: sparked }" d="M66 132h6V54" />
        <path class="found" :class="{ on: sparked }" d="M66 132h6V54" pathLength="100" />
        <circle class="lamp" :class="{ lit }" cx="50" cy="132" r="16" />
        <path class="cross" d="m39 121 22 22m0-22-22 22" />
      </svg>
      <span class="l-bench-state" :class="{ good: done }"><i :class="{ off: done }">{{ fr ? '1 fil manque' : '1 wire left' }}</i><i :class="{ off: !done }">{{ fr ? 'Complet' : 'Complete' }}</i></span>
    </div>
  </div>

  <!-- From one screen to the other: both edges light up, and the wire is known on the phone. -->
  <i class="s-o s-glow l-bench-edge d-z3 d-scenery" :style="at(718, 244, 6, 120, { show: is('snap', 'light') })" />
  <i class="s-o s-glow l-bench-edge l-bench-edge--in d-z3 d-scenery" :style="at(729, 244, 6, 120, { show: is('snap', 'light') })" />
  <i class="s-o s-wave l-bench-wave d-z3 d-scenery" :class="{ on: is('snap') }" :style="at(727, 304, 0, 0)" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Check, TriangleAlert } from '@lucide/vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import AppWindow from './AppWindow.vue'
import { useMarks } from './marks'
import { benchStage, BOX } from './sets/bench'
import Set from './three/Set.vue'

const { is, span, beat, fr } = useScene()

const { marks, spot } = useMarks([0, 0, BOX[2], BOX[3]])
const tip = computed(() => spot('tip'))

const sparked = computed(() => span('snap', 'admire'))
const done = computed(() => span('light', 'admire'))
const lit = done
</script>
