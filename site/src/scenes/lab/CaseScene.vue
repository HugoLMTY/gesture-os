<!-- Foundry on the big screen of the lab. The board sticks out of the case: one click on Fit, in the dock, and Foundry
     stretches the case by itself until it all fits, the lid settles, a click sends it to the printer, in yellow. -->
<template>
  <i class="s-o l-case-aura d-z1 d-scenery" :style="at(596, 80, 358, 400, { show: span('print', 'done') })" />

  <!-- The desk. -->
  <div class="s-o l-case-desk d-z2 d-scenery" :style="at(-100, 446, 1200, 130)"><i /></div>
  <i class="s-o l-case-neck d-z2 d-scenery" :style="at(364, 410, 84, 40)" />
  <i class="s-o l-case-base d-z2 d-scenery" :style="at(316, 440, 180, 12)" />

  <!-- The big screen. -->
  <AppWindow class="s-o l-case-win d-z2 d-scenery" :style="at(...BOX)" foundry small>
    <Set v-model:marks="marks" :build="model" :beat="beat" />

    <!-- The dimension, drawn under the case and as long as it. -->
    <svg class="l-case-cote" :class="{ good: fits }" :viewBox="`0 0 ${BOX[2]} ${BOX[3]}`">
      <path class="ext" :d="`M${p('a')}L${p('la')}M${p('b')}L${p('lb')}`" />
      <path class="line" :d="`M${p('la')}L${p('lb')}`" />
      <circle :cx="x('la')" :cy="y('la')" r="3.5" /><circle :cx="x('lb')" :cy="y('lb')" r="3.5" />
    </svg>
    <p class="l-case-mm" :class="{ good: fits }" :style="{ left: u((x('la') + x('lb')) / 2), top: u((y('la') + y('lb')) / 2) }">{{ mm }} mm</p>
    <p class="l-chip l-case-state" :class="{ good: fits }">
      <component :is="fits ? Check : TriangleAlert" />{{ fits ? (fr ? 'Tout rentre.' : 'It all fits.') : fr ? 'La carte dépasse.' : 'The board sticks out.' }}
    </p>
    <p class="l-case-go" :class="{ ready: fits, hot: is('close'), down: is('print'), sent: span('layers', 'done') }">
      <component :is="span('layers', 'done') ? Check : Printer" />{{ span('layers', 'done') ? (fr ? 'Envoyé' : 'Sent') : fr ? 'Imprimer' : 'Print' }}
    </p>

    <!-- The dock of Foundry. Only the Fit button says its name. -->
    <div class="l-dock l-case-dock">
      <span><ScanEye /></span>
      <b class="l-case-fit" :class="{ hot: is('hover'), press: is('click'), on: span('click', 'fit'), busy: span('grow', 'more') }">
        <i>
          <Scaling />
          <svg class="l-case-fit__ring" :class="{ run: span('grow', 'fit') }" viewBox="0 0 30 30">
            <circle cx="15" cy="15" r="13" :style="{ strokeDashoffset: left }" />
          </svg>
        </i>
        {{ fr ? 'Ajuster' : 'Fit' }}
      </b>
      <span :class="{ on: span('print', 'done') }"><LayoutGrid /></span>
    </div>
  </AppWindow>

  <!-- The printer, its spool and how far it is. -->
  <div class="s-o l-case-spool d-z3 d-scenery" :style="at(755, 110, 86, 86)">
    <i :class="{ turning: span('print', 'layers') }"><em /><em /><em /></i>
  </div>
  <svg class="s-o l-case-thread d-z3 d-scenery" viewBox="0 0 70 80" :style="at(703, 158, 70, 80)"><path d="M62 2C30 -4 4 30 26 76" /></svg>
  <div class="s-o l-case-printer d-z3 d-scenery" :style="at(686, 188, 172, 236)">
    <Set :build="machine" :beat="beat" />
  </div>
  <div class="s-o l-case-progress d-z3 d-scenery" :class="{ done: pct === 100 && is('done', 'reset') }" :style="at(689, 420, 166, 28)">
    <i><em :style="{ width: `${idle ? 0 : pct}%` }" /></i>
  </div>

  <!-- The mouse: two clicks, and nothing else to do. -->
  <i class="s-o l-case-pad d-z3 d-scenery" :style="at(490, 456, 156, 58)" />
  <div class="s-o l-case-mouse d-z4" :class="{ down: pressed }" :style="at(mouseX, 448, 46, 68, { turn: -8 })">
    <svg viewBox="0 0 46 68">
      <path class="body" d="M23 2C9 2 3 12 3 30v10c0 17 8 26 20 26s20-9 20-26V30C43 12 37 2 23 2z" />
      <path class="key" d="M22 3C10 3 4.500 12 4.500 28H22z" />
      <path class="seam" d="M23 3v26M4 29h38" /><rect class="wheel" x="20" y="10" width="6" height="12" rx="3" />
    </svg>
  </div>

  <!-- The file on its way: both edges light up, and the shape goes across. -->
  <div class="s-o l-case-ghost d-zm" :class="{ on: is('print') }" :style="at(BOX[0] + 140, BOX[1] + 166, 0, 0)"><span><svg viewBox="-12 -20 236 74"><path :d="ARM" /></svg></span></div>
  <i class="s-o s-glow l-case-edge d-z3 d-scenery" :style="at(668, 220, 6, 130, { show: is('print') })" />
  <i class="s-o s-glow l-case-edge l-case-edge--in d-z3 d-scenery" :style="at(685, 260, 6, 130, { show: is('print') })" />
  <i class="s-o s-wave l-case-wave d-z3 d-scenery" :class="{ on: is('print') }" :style="at(679, 305, 0, 0)" />

  <!-- At the point of action: the click on Fit, the snap when it all fits, the click on Print. -->
  <div class="s-o l-case-click l-case-click--fit d-z2 d-scenery" :class="{ on: is('click') }" :style="at(...FIT, 0, 0)"><i /></div>
  <div class="s-o l-case-snap d-z2 d-scenery" :class="{ on: is('fit') }" :style="at(...onStage('board'), 0, 0)"><i /><i /></div>
  <div class="s-o l-case-click d-z2 d-scenery" :class="{ on: is('print') }" :style="at(...GO, 0, 0)"><i /></div>
  <Pointer class="l-case-pointer d-z2 d-scenery" :x="pointer[0]" :y="pointer[1]" :down="pressed" color="#f4f5f5" />
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check, LayoutGrid, Printer, Scaling, ScanEye, TriangleAlert } from '@lucide/vue'
import { at } from '../../stage/beats'
import Pointer from '../../stage/Pointer.vue'
import { useScene } from '../../stage/scene'
import AppWindow from './AppWindow.vue'
import { useMarks } from './marks'
import { caseModel, LONG, printer, SHORT } from './sets/case'
import Set from './three/Set.vue'

const { is, span, beat, fr } = useScene()
const u = (n: number) => `calc(var(--u) * ${n})`

/** The window of Foundry. */
const BOX: [number, number, number, number] = [148, 22, 516, 396]
/** The print button, on the stage. */
const GO: [number, number] = [BOX[0] + 432, BOX[1] + 308]
/** The Fit button, in the middle of the dock. */
const FIT: [number, number] = [BOX[0] + BOX[2] / 2, BOX[1] + BOX[3] - 34]
// The outline of an arm, for what is drawn flat.
const ARM = 'M0 0H145C175 0 195 17 215 46Q217 62 201 56C181 35 170 21 145 20H0Z'

const mm = ref(SHORT)
const pct = ref(0)
const model = () => caseModel((v) => (mm.value = v))
const machine = () => printer((v) => (pct.value = v))

// The marks of the set, in units of the window.
const { marks, spot } = useMarks([0, 0, BOX[2], BOX[3]])
const x = (name: string) => spot(name)[0]
const y = (name: string) => spot(name)[1]
const p = (name: string) => `${x(name).toFixed(1)} ${y(name).toFixed(1)}`
const onStage = (name: string): [number, number] => [BOX[0] + x(name), BOX[1] + y(name)]

const fits = computed(() => mm.value >= LONG)
const idle = computed(() => !span('print', 'reset'))
// What is left of the ring around the icon while Foundry works: a circle of radius 13.
const RING = 2 * Math.PI * 13
const left = computed(() => RING * (is('fit', 'close') ? 0 : is('more') ? 1 / 3 : is('grow') ? 2 / 3 : 1))

const pressed = computed(() => is('click', 'print'))
const pointer = computed<[number, number]>(() => {
  // Beside the label, not on it. It does not move again until Foundry is done.
  if (span('hover', 'fit')) return [FIT[0] + 42, FIT[1] + 8]
  if (is('close', 'print')) return GO
  if (is('layers')) return [GO[0] - 30, GO[1] + 30]
  if (is('done')) return [GO[0] - 80, GO[1] + 24]
  if (is('reset')) return [BOX[0] + 372, BOX[1] + 312]
  return [BOX[0] + 340, BOX[1] + 322]
})
// The mouse on its pad goes where the pointer goes, much less far.
const mouseX = computed(() => 530 + (pointer.value[0] - BOX[0] - 250) * 0.22)
</script>
