<!-- An electronics bench, shown live on a screen, a tablet (its diagram) and a phone (its run panel): a part pinched and
     dragged in the air lands on all three, and Run on the phone lights the LED everywhere, the real board included. -->
<template>
  <!-- the worktop, the screen's foot, the iron and the real board: what says "workbench" before anything moves -->
  <div class="s-o d-am-desk d-z1 d-scenery" :style="at(-200, 442, 1400, 100)" />
  <svg class="s-o d-am-leg d-z1 d-scenery" viewBox="0 0 120 86" :style="at(305, 362, 120, 86)"><path d="M48 0h24v72h34v12H14V72h34z" /></svg>
  <svg class="s-o d-am-iron d-z1 d-scenery" viewBox="0 0 200 100" :style="at(150, 386, 200, 100)">
    <path class="d-am-cable" d="M160 26c36-10 30 60-6 62s-60-8-104 4" />
    <path class="d-am-stand" d="M22 86h92v10H22zM68 86L56 56" />
    <path class="d-am-tip" d="M16 70l30-14" />
    <path class="d-am-barrel" d="M46 56l40-18" />
    <path class="d-am-grip" d="M88 38l68-30" />
    <circle class="d-am-ring" cx="56" cy="52" r="13" />
  </svg>
  <svg class="s-o d-am-real d-z1 d-scenery" viewBox="0 0 170 80" :style="at(408, 408, 170, 80)">
    <path class="d-am-usb" d="M12 42c-20 0-10-34-40-34" />
    <rect class="d-am-pcb" x="10" y="16" width="150" height="56" rx="8" />
    <path class="d-am-pins" d="M24 24h96M24 64h122" />
    <rect class="d-am-chip" x="38" y="32" width="36" height="24" rx="3" />
    <BenchLed :on="lit" transform="translate(130 36) scale(0.9)" />
  </svg>

  <!-- the bench itself -->
  <div class="s-o d-tv d-am-dev d-z1 d-scenery" :style="at(150, 56, 430, 310)">
    <svg viewBox="0 0 430 310">
      <defs>
        <pattern :id="holes" width="16" height="16" patternUnits="userSpaceOnUse" x="4" y="4"><circle class="d-am-hole" cx="8" cy="8" r="2.4" /></pattern>
      </defs>
      <text class="d-am-name" x="18" y="34">{{ fr ? 'Banc d’essai' : 'Test bench' }}</text>

      <rect class="d-am-plate" x="140" y="50" width="272" height="166" rx="12" />
      <rect x="148" y="66" width="256" height="134" :fill="`url(#${holes})`" stroke="none" />
      <path class="d-am-rail d-am-rail--plus" d="M152 60h248" />
      <path class="d-am-rail d-am-rail--minus" d="M152 207h248" />

      <path class="d-am-wire d-am-wire--signal" d="M100 112C150 112 160 170 196 168S222 160 222 140" />
      <path class="d-am-wire d-am-wire--row" d="M238 138v12h34" />
      <path class="d-am-wire d-am-wire--gnd" d="M328 150h16c34 0 30 40-20 40H180c-40 0-40-16-80-16" />

      <rect class="d-am-pcb" x="18" y="58" width="84" height="150" rx="10" />
      <rect class="d-am-port" x="42" y="50" width="36" height="20" rx="3" />
      <rect class="d-am-chip" x="34" y="108" width="42" height="42" rx="4" />
      <path class="d-am-pins" d="M92 86v104M28 86v104" />

      <g transform="translate(300 150)">
        <rect class="d-am-res" x="-28" y="-10" width="56" height="20" rx="10" />
        <path class="d-am-bands" d="M-14-10v20M-2-10v20M14-10v20" />
      </g>

      <circle class="d-am-spot" :class="{ on: !placed }" cx="230" cy="112" r="30" />
      <g class="d-am-in" :class="{ on: placed }" transform="translate(230 112)"><BenchLed :on="lit" /></g>
      <circle class="d-am-new" :class="{ on: is('snap') }" cx="230" cy="110" r="38" />

      <!-- the tray the parts come from -->
      <rect class="d-am-tray" x="14" y="228" width="402" height="70" rx="12" />
      <g transform="translate(96 263)">
        <path class="d-am-lead" d="M-42 0h84" />
        <rect class="d-am-res" x="-26" y="-10" width="52" height="20" rx="10" />
        <path class="d-am-bands" d="M-12-10v20M0-10v20M14-10v20" />
      </g>
      <g class="d-am-in" :class="{ on: is('reach') }" transform="translate(215 263)"><BenchLed /></g>
      <g transform="translate(334 263)">
        <rect class="d-am-key" x="-24" y="-24" width="48" height="48" rx="8" /><circle class="d-am-cap" r="13" />
      </g>
    </svg>
  </div>

  <!-- the same circuit, as a diagram -->
  <div class="s-o d-tablet d-am-dev d-z1 d-scenery" :style="at(606, 56, 236, 170)">
    <svg viewBox="0 0 236 170">
      <text class="d-am-name" x="16" y="30">{{ fr ? 'Schéma' : 'Diagram' }}</text>
      <path class="d-am-line" d="M62 82h42M134 82h18l5-11 9 22 9-22 9 22 9-22 5 11h14v56H62" />
      <rect class="d-am-line" x="20" y="64" width="42" height="92" rx="6" />
      <circle class="d-am-spot" :class="{ on: !placed }" cx="119" cy="82" r="20" />
      <g class="d-am-sym d-am-in" :class="{ on: placed, lit }">
        <path d="M104 82h3M107 67v30l24-15zM131 67v30M131 82h3" />
        <path class="d-am-sym__rays" d="M122 62l13-13M135 49h-8M135 49v8M137 68l13-13M150 55h-8M150 55v8" />
      </g>
      <circle class="d-am-new" :class="{ on: is('snap') }" cx="119" cy="82" r="30" />
    </svg>
  </div>

  <!-- the run panel -->
  <div class="s-o d-phone d-am-dev d-z1 d-scenery" :style="at(712, 250, 130, 236)">
    <svg viewBox="0 0 130 236">
      <circle class="d-am-lamp" :class="{ on: lit }" cx="65" cy="78" r="48" />
      <circle class="d-am-spot" :class="{ on: !placed }" cx="65" cy="78" r="30" />
      <g class="d-am-in" :class="{ on: placed }" transform="translate(65 84) scale(1.1)"><BenchLed :on="lit" /></g>
      <circle class="d-am-new" :class="{ on: is('snap') }" cx="65" cy="78" r="44" />
      <text class="d-am-state d-am-in" :class="{ on: !lit }" x="65" y="154" text-anchor="middle">{{ fr ? 'éteinte' : 'off' }}</text>
      <text class="d-am-state d-am-in" :class="{ on: lit }" x="65" y="154" text-anchor="middle">{{ fr ? 'allumée' : 'on' }}</text>
      <g class="d-am-run" :class="{ down: is('run') }">
        <rect x="14" y="176" width="102" height="40" rx="20" />
        <text x="65" y="204" text-anchor="middle">{{ fr ? 'Lancer' : 'Run' }}</text>
      </g>
    </svg>
  </div>

  <Camera :x="333" :y="24" :on="is('reach', 'pinch', 'drag', 'snap')" />

  <!-- the part in the air: it rides between thumb and index, so it takes the hand's depth and timing -->
  <svg class="s-o d-am-carry d-z1" viewBox="-24 -30 48 60" :style="at(part[0] - 24, part[1] - 30, 48, 60, { show: is('pinch', 'drag'), scale: is('pinch', 'drag') ? 1.25 : 1 })">
    <BenchLed />
  </svg>
  <Hand class="d-z1" :x="hand[0]" :y="hand[1]" :pinch="is('pinch', 'drag')" :size="170" />

  <i class="s-o d-am-tap d-z1" :class="{ on: is('run') }" :style="at(810, 448, 0, 0)" />
  <Pointer class="d-am-finger d-z1" touch :x="finger[0]" :y="finger[1]" :down="is('run')" :show="is('snap', 'run', 'lit')" />
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import Hand from '../../stage/Hand.vue'
import Pointer from '../../stage/Pointer.vue'
import BenchLed from './BenchLed.vue'
import Camera from './Camera.vue'

const { is, span, fr } = useScene()
const holes = useId()
const placed = computed(() => span('snap'))
const lit = computed(() => is('lit'))

// On the stage: the LED in the tray, and its place on the breadboard.
const TRAY: [number, number] = [365, 319]
const SPOT: [number, number] = [380, 168]
const part = computed(() => (span('drag') ? SPOT : TRAY))
// Where thumb meets index in a hand of 170 units, from its corner: under the dome of the LED, so that the two fingers are seen holding its legs.
const pinched = ([x, y]: [number, number]): [number, number] => [x - 45, y - 29]
const hand = computed<[number, number]>(() => {
  if (is('reach')) return [TRAY[0] - 30, TRAY[1] - 34]
  if (is('pinch')) return pinched(TRAY)
  if (is('drag')) return pinched(SPOT)
  // Let go: out of the way of what just changed.
  return [520, 292]
})
const finger = computed<[number, number]>(() => (is('run') ? [810, 448] : [822, 472]))
</script>
