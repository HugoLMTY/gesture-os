<!-- The team stand-up: a dashboard on the office wall, one gamepad on the high table. The selection goes from chart to
     chart; a press and one fills the screen; a press back and it returns. -->
<template>
  <svg class="s-o d-nt-notes d-z1 d-scenery" viewBox="0 0 50 180" :style="at(154, 60, 50, 180)">
    <path style="fill: var(--s-coral)" d="M4 4h42v40l-8 8H4z" /><path style="fill: var(--s-mint)" d="M2 66h42v40l-8 8H2z" /><path style="fill: var(--s-violet)" d="M6 128h42v40l-8 8H6z" />
    <path class="ink" d="M11 18h28M11 28h20M9 80h28M9 90h22M13 142h28M13 152h16" />
  </svg>
  <svg class="s-o d-nt-plant d-z2 d-scenery" viewBox="0 0 62 320" :style="at(792, 200, 62, 320)">
    <path class="stem" d="M31 240V60" />
    <path class="leaf" d="M31 70C10 62 6 30 18 8c18 12 22 40 13 62zM31 130C54 124 62 96 56 70c-22 8-32 32-25 60zM31 170C10 168 0 146 4 118c22 4 32 26 27 52zM31 222c22-2 32-24 28-50-22 4-32 24-28 50z" />
    <path class="pot" d="M10 236h42l-7 80H17z" />
  </svg>
  <div class="s-o d-tv d-nt-board d-z1 d-scenery" :style="at(222, 12, 556, 344)">
    <div class="s-o d-nt-chart d-nt-line" :style="tile(1)">
      <p>{{ fr ? 'Visites' : 'Visits' }}</p>
      <svg viewBox="0 0 100 50" preserveAspectRatio="none"><path class="area" d="M0 42L18 30 34 36 52 18 68 24 84 8 100 14V50H0z" /><path class="stroke" d="M0 42L18 30 34 36 52 18 68 24 84 8 100 14" /></svg>
    </div>
    <div class="s-o d-nt-chart d-nt-donut" :style="tile(3)">
      <svg viewBox="0 0 42 42"><circle class="a" cx="21" cy="21" r="15" pathLength="100" /><circle class="b" cx="21" cy="21" r="15" pathLength="100" /><circle class="c" cx="21" cy="21" r="15" pathLength="100" /></svg>
      <span><i style="background: var(--primary)" /><i style="background: var(--s-coral)" /><i style="background: var(--s-violet)" /></span>
    </div>
    <div class="s-o d-nt-chart d-nt-number" :style="tile(2)">
      <p>{{ fr ? 'Objectif' : 'Goal' }}</p>
      <b>86<small>%</small></b>
    </div>
    <div class="s-o d-nt-chart d-nt-bars" :class="{ open }" :style="tile(0)">
      <p>{{ fr ? 'Tickets clos' : 'Tickets closed' }}</p>
      <b class="d-nt-total">37</b>
      <span class="d-nt-back"><i>B</i><Undo2 /></span>
      <div class="d-nt-plot">
        <i class="d-nt-goal" />
        <div v-for="(v, k) in BARS" :key="k" :class="{ best: k === 3 }">
          <i :style="{ height: `${v * 8}%` }"><em>{{ v }}</em></i>
          <small>{{ (fr ? 'LMMJV' : 'MTWTF')[k] }}</small>
        </div>
      </div>
    </div>
    <div class="s-o d-nt-select" :style="at(box[0] - 7, box[1] - 7, box[2] + 14, box[3] + 14, { show: !open })" />
  </div>
  <svg class="s-o d-nt-table d-z3 d-scenery" viewBox="0 0 680 68" :style="at(160, 448, 680, 68)"><rect x="0" y="0" width="680" height="16" rx="8" /><path d="M110 16h16v52h-16zM554 16h16v52h-16z" /></svg>
  <svg v-for="(m, k) in MUGS" :key="k" class="s-o d-nt-mug d-z3 d-scenery" viewBox="0 0 44 44" :style="at(m[0], 406, 44, 44)">
    <path class="ear" d="M32 14h3a8 8 0 0 1 0 16h-3" /><path :style="{ fill: m[1] }" d="M4 6h30v30a7 7 0 0 1-7 7H11a7 7 0 0 1-7-7z" />
  </svg>
  <Pad class="d-nt-pass" :x="side ? 582 : 268" :y="359" :w="150" :dir="dir" :press="is('open') ? 'a' : is('back') ? 'b' : undefined" />
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Undo2 } from '@lucide/vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import Pad from './Pad.vue'

const { is, beat, fr } = useScene()
// Bars, line, number, ring: the selection goes round them clockwise, one push of the cross each.
const BOXES: [number, number, number, number][] = [[14, 14, 257, 151], [285, 14, 257, 151], [14, 179, 257, 151], [285, 179, 257, 151]]
const BARS = [6, 9, 5, 11, 6]
const MUGS: [number, string][] = [[196, 'var(--s-mint)'], [756, 'var(--s-violet)']]
const open = computed(() => is('open'))
const selected = computed(() => ({ right: 1, down: 3, left: 2 })[beat.value as 'right'] ?? 0)
const box = computed(() => BOXES[selected.value]!)
const dir = computed(() => (is('right', 'down', 'left', 'up') ? (beat.value as 'up') : undefined))
function tile(i: number) {
  const b = BOXES[i]!
  if (i === 0 && open.value) return at(12, 12, 532, 320)
  return at(b[0], b[1], b[2], b[3], { show: !open.value })
}
// After the press back, the gamepad is passed to the next one: it slides to the other mug and stays there.
const side = ref(false)
watch(beat, (name) => name === 'back' && (side.value = !side.value))
</script>
