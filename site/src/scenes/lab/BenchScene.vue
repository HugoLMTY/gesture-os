<!-- Teardown, the bench, on a tablet that stands on the workbench. A finger holds the loose wire and drags it to its hole.
     The same project is open on a phone beside it, as a diagram: the two always agree. -->
<template>
  <!-- The wall: tools, parts, and how often it has sparked. -->
  <div class="s-o l-bench-peg d-z1 d-scenery" :style="at(6, 26, 118, 300)">
    <Wrench class="l-bench-peg__a" /><Scissors class="l-bench-peg__b" /><Ruler class="l-bench-peg__c" /><i class="l-bench-peg__tape" /><i class="l-bench-peg__wire" />
  </div>
  <div class="s-o l-bench-bins d-z1 d-scenery" :style="at(878, 36, 112, 132)">
    <i v-for="n in 9" :key="n" />
  </div>
  <!-- The light of the lamp spills on the room. -->
  <i class="s-o l-bench-spill d-z1 d-scenery" :style="at(60, -40, 880, 560, { show: lit })" />

  <div class="s-o l-bench-count d-z1 d-scenery" :class="{ on: sparked }" :style="at(734, 20, 124, 96)">
    <p>{{ fr ? 'Étincelles' : 'Sparks' }}</p>
    <b><Zap aria-hidden="true" /><span><em><i>0</i><i>1</i><i>2</i></em></span></b>
    <p class="l-bench-count__last"><span :class="{ off: record }">{{ fr ? 'La dernière fois : 11' : 'Last time: 11' }}</span><strong :class="{ off: !record }">{{ fr ? 'Nouveau record' : 'New record' }}</strong></p>
  </div>

  <!-- The bench, its mat. -->
  <div class="s-o l-bench-top d-z2 d-scenery" :style="at(-100, 426, 1200, 130)"><i /></div>
  <i class="s-o l-bench-stand d-z2 d-scenery" :style="at(320, 412, 220, 34)" />

  <!-- The tablet. What lies on the 3D picture stays inside it, so that it moves with it. -->
  <div class="s-o l-bench-tablet d-z2 d-scenery" :style="at(...BOX)">
    <AppWindow class="l-bench-app" :project="fr ? 'Lunettes' : 'Glasses'" :view="1" :dock="['pick', 'wires', 'auto', 'pins', 'centre']" :active="span('hold', 'snap') ? 'wires' : 'pick'">
      <Set v-model:marks="marks" :build="bench" :beat="beat" />
      <div class="s-o l-panel" :style="at(380, 54, 174)">
        <p class="l-panel__top"><ShieldCheck />Circuit</p>
        <p class="l-panel__tabs"><b class="on">{{ fr ? 'Vérifier' : 'Check' }}<em class="l-bench-badge" :class="{ gone: done }">1</em></b><span>{{ fr ? 'Essai' : 'Trial' }}</span><span>Code</span></p>
        <div class="l-bench-says">
          <p class="l-panel__line warn" :class="{ off: done }"><TriangleAlert />{{ fr ? 'Lampe : GND n’est pas relié à la masse.' : 'Lamp: GND is not connected to ground.' }}</p>
          <p class="l-panel__line good" :class="{ off: !done }"><Check />{{ fr ? 'Tout est relié. La lampe s’allume.' : 'All connected. The light is on.' }}</p>
        </div>
        <p class="l-panel__part"><i><Check /></i>{{ fr ? 'Carte' : 'Board' }}<span>3V3</span></p>
        <p class="l-panel__part l-bench-part" :class="{ bad: !done }"><i><component :is="done ? Check : TriangleAlert" /></i>{{ fr ? 'Lampe' : 'Lamp' }}<span>{{ lit ? (fr ? '2,9 V' : '2.9 V') : '0 V' }}</span></p>
      </div>
      <span class="s-o l-chip l-bench-loose" :style="at(16, 54, undefined, undefined, { show: is('unplug') })"><Unplug />{{ fr ? 'Faux contact.' : 'Loose wire.' }}</span>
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

  <!-- The same circuit as a diagram, on the phone. -->
  <i class="s-o l-bench-foot d-z3 d-scenery" :style="at(748, 408, 96, 24)" />
  <div class="s-o d-phone l-bench-phone d-z3 d-scenery" :style="at(736, 136, 120, 272)">
    <div class="l-bench-plan" :class="{ bump: is('snap') }">
      <p><Workflow aria-hidden="true" />{{ fr ? 'Schéma' : 'Diagram' }}</p>
      <svg viewBox="0 0 120 190">
        <rect class="part" x="10" y="14" width="46" height="58" rx="6" />
        <text x="33" y="34">{{ fr ? 'Carte' : 'Board' }}</text>
        <text class="pin" x="50" y="51" text-anchor="end">D4</text>
        <text class="pin" x="33" y="68">GND</text>
        <path class="red" d="M56 47H92V92" />
        <path class="ground" d="M33 72V166H60" />
        <path class="ground" d="M60 156v20M66 160v12M72 164v4" />
        <circle class="lamp" :class="{ lit }" cx="92" cy="106" r="14" />
        <path class="cross" d="m82 96 20 20m0-20-20 20" />
        <path class="missing" :class="{ off: sparked }" d="M92 120v22H33" />
        <path class="found" :class="{ on: sparked }" d="M92 120v22H33" pathLength="100" />
        <circle class="node" :class="{ on: sparked }" cx="33" cy="142" r="4" />
        <text x="56" y="110" class="name">{{ fr ? 'Lampe' : 'Lamp' }}</text>
      </svg>
      <span class="l-bench-state" :class="{ good: done }"><i :class="{ off: done }">{{ fr ? '1 fil manque' : '1 wire left' }}</i><i :class="{ off: !done }">{{ fr ? 'Complet' : 'Complete' }}</i></span>
    </div>
  </div>

  <!-- From one screen to the other: both edges light up, and the wire is known on the phone. -->
  <i class="s-o s-glow l-bench-edge d-z3 d-scenery" :style="at(718, 214, 6, 120, { show: is('snap', 'light') })" />
  <i class="s-o s-glow l-bench-edge l-bench-edge--in d-z3 d-scenery" :style="at(730, 214, 6, 120, { show: is('snap', 'light') })" />
  <i class="s-o s-wave l-bench-wave d-z3 d-scenery" :class="{ on: is('snap') }" :style="at(727, 274, 0, 0)" />

  <!-- What is on the bench. -->
  <div class="s-o l-bench-meter d-z3 d-scenery" :style="at(880, 320, 100, 158)">
    <p><b :class="{ off: lit }">0.00</b><b :class="{ off: !lit }">2.91</b><em>V</em></p>
    <i class="l-bench-meter__knob" :class="{ on: span('warn', 'unplug') }" />
    <span><i /><i /></span>
  </div>
  <svg class="s-o l-bench-leads d-z3 d-scenery" viewBox="0 0 140 70" :style="at(844, 450, 140, 70)">
    <path class="r" d="M76 8c-4 44-42 22-72 48" /><path class="k" d="M104 8c2 52-44 40-70 58" />
  </svg>

  <div class="s-o l-bench-iron d-z4 d-scenery" :style="at(14, 360, 190, 130)">
    <svg viewBox="0 0 190 130">
      <path class="smoke" d="M26 44c-10-12 10-18 0-34" /><path class="smoke smoke--b" d="M34 46c-10-12 10-18 0-34" />
      <path class="cord" d="M168 62c30 8 24 52-14 52S96 134 60 122" />
      <path class="tip" d="M28 50 66 68" />
      <path class="neck" d="M60 65 92 79" />
      <path class="handle" d="M92 79 164 63" />
      <path class="coil" d="M56 72c-4 14 8 22 12 6s14-12 10 6 14 16 16-2" />
      <rect class="base" x="36" y="96" width="110" height="24" rx="10" />
      <ellipse class="sponge" cx="120" cy="96" rx="18" ry="6" />
    </svg>
  </div>
  <div class="s-o l-bench-spool d-z3 d-scenery" :style="at(214, 444, 66, 56)"><i /><i /><i /></div>
  <svg class="s-o l-bench-parts d-z3 d-scenery" viewBox="0 0 280 46" :style="at(560, 450, 280, 46)">
    <g v-for="(p, k) in RESISTORS" :key="k" :transform="`translate(${p[0]} ${p[1]}) rotate(${p[2]})`">
      <path class="leg" d="M-26 0h52" /><rect x="-12" y="-6" width="24" height="12" rx="6" /><path class="band" d="M-5-6v12M1-6v12" /><path class="band band--b" d="M7-6v12" />
    </g>
  </svg>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Check, Ruler, Scissors, ShieldCheck, TriangleAlert, Unplug, Workflow, Wrench, Zap } from '@lucide/vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import AppWindow from './AppWindow.vue'
import { useMarks } from './marks'
import { bench } from './sets/bench'
import Set from './three/Set.vue'

const { is, span, beat, fr } = useScene()

/** The place of the tablet, which is also the picture of the set (`SHAPE` there). */
const BOX: [number, number, number, number] = [148, 14, 566, 408]
const { marks, spot } = useMarks([0, 0, BOX[2], BOX[3]])
const tip = computed(() => spot('tip'))

const sparked = computed(() => span('snap', 'admire'))
const done = computed(() => span('light', 'admire'))
const lit = done
const record = computed(() => is('admire'))

// What lies by the bench: place and angle.
const RESISTORS = [[34, 24, -14], [96, 30, 22], [150, 16, 4]]
</script>
