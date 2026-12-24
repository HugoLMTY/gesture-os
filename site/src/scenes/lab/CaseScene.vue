<!-- Foundry on the big screen of the lab. The board sticks out of the case: the mouse takes the handle and pulls until
     it all fits, the lid settles, a click sends it to the printer, which only has yellow. -->
<template>
  <!-- On the wall: the tries that did not make it, and the two colours that ran out. -->
  <div class="s-o l-case-shelf d-z1 d-scenery" :style="at(8, 70, 122, 132)">
    <svg viewBox="0 0 122 96">
      <path v-for="(t, k) in TRIES" :key="k" :d="ARM" :transform="`translate(${t[0]} ${t[1]}) rotate(${t[2]}) scale(${t[3]})`" :style="{ fill: t[4] }" />
    </svg>
    <i />
    <p>{{ fr ? 'Essais 1 à 6' : 'Tries 1 to 6' }}</p>
  </div>
  <div class="s-o l-case-rack d-z1 d-scenery" :style="at(880, 60, 108, 200)">
    <p v-for="s in spools" :key="s.name"><i :style="{ borderColor: s.colour }" /><b>{{ s.name }} · 0 g</b></p>
  </div>
  <i class="s-o l-case-aura d-z1 d-scenery" :style="at(590, 60, 360, 420, { show: span('print', 'done') })" />

  <!-- The desk. -->
  <div class="s-o l-case-desk d-z2 d-scenery" :style="at(-100, 434, 1200, 130)"><i /></div>
  <i class="s-o l-case-neck d-z2 d-scenery" :style="at(347, 392, 84, 48)" />
  <i class="s-o l-case-base d-z2 d-scenery" :style="at(299, 434, 180, 12)" />

  <!-- The big screen. -->
  <AppWindow class="s-o d-z2 d-scenery" :style="at(...BOX)" foundry :dock="['views', 'apart', 'cut', 'xray', 'open', 'plates']"
    :active="span('print', 'done') ? 'plates' : is('close') ? 'open' : 'xray'">
    <Set v-model:marks="marks" :build="model" :beat="beat" />

    <!-- The dimension, drawn under the case and as long as it. -->
    <svg class="l-case-cote" :class="{ good: fits }" :viewBox="`0 0 ${BOX[2]} ${BOX[3]}`">
      <path class="ext" :d="`M${p('a')}L${p('la')}M${p('b')}L${p('lb')}`" />
      <path class="line" :d="`M${p('la')}L${p('lb')}`" />
      <circle :cx="x('la')" :cy="y('la')" r="3.5" /><circle :cx="x('lb')" :cy="y('lb')" r="3.5" />
    </svg>
    <p class="l-case-mm" :class="{ good: fits }" :style="{ left: u((x('la') + x('lb')) / 2), top: u((y('la') + y('lb')) / 2) }">{{ mm }} mm</p>
    <p class="s-o l-chip l-case-out" :style="at(30, 66, undefined, undefined, { show: span('short', 'more') || is('reset') })">
      <TriangleAlert />{{ fr ? 'La carte dépasse.' : 'The board sticks out.' }}
    </p>

    <div class="s-o l-panel l-case-panel" :style="at(328, 52, 156)">
      <p class="l-panel__top"><Layers />{{ fr ? 'Pièces' : 'Parts' }}<span>{{ grams }} g</span></p>
      <p v-for="part in parts" :key="part[0]" class="l-panel__part"><i><Check /></i>{{ part[0] }}<span>{{ part[1] }}</span></p>
      <p class="l-case-play" :class="{ good: fits }">{{ fr ? 'Jeu' : 'Play' }}<b>{{ play }}</b></p>
      <div class="l-case-says">
        <p :class="{ off: said !== 0 }">{{ fr ? 'La carte insiste.' : 'The board insists.' }}</p>
        <p :class="{ off: said !== 1 }">{{ fr ? 'Tout rentre, avec 0,3 mm de jeu.' : 'Everything fits, 0.3 mm to spare.' }}</p>
        <p :class="{ off: said !== 2 }">{{ fr ? 'Parti à côté.' : 'Gone next door.' }}</p>
      </div>
      <p class="l-case-go" :class="{ ready: fits, hot: is('close'), down: is('print'), sent: span('layers', 'done') }">
        <component :is="span('layers', 'done') ? Check : Printer" />{{ span('layers', 'done') ? (fr ? 'Envoyé' : 'Sent') : fr ? 'Imprimer' : 'Print' }}
      </p>
    </div>
  </AppWindow>

  <!-- The printer, its spool and its little screen. -->
  <div class="s-o l-case-spool d-z3 d-scenery" :style="at(742, 46, 92, 92)">
    <i :class="{ turning: span('print', 'layers') }"><em /><em /><em /></i>
  </div>
  <svg class="s-o l-case-thread d-z3 d-scenery" viewBox="0 0 70 80" :style="at(690, 100, 70, 80)"><path d="M62 2C30 -4 4 30 26 76" /></svg>
  <div class="s-o l-case-printer d-z3 d-scenery" :style="at(664, 126, 200, 262)">
    <Set :build="machine" :beat="beat" />
  </div>
  <div class="s-o l-case-lcd d-z3 d-scenery" :class="{ done: pct === 100 && is('done', 'reset') }" :style="at(668, 376, 192, 66)">
    <b>{{ idle ? (fr ? 'Prête' : 'Ready') : `${pct} %` }}</b>
    <span>{{ left }}</span>
    <i><em :style="{ width: `${idle ? 0 : pct}%` }" /></i>
  </div>
  <p class="s-o l-case-note d-z3 d-scenery" :style="at(662, 448, 196, 40, { turn: -2 })">{{ fr ? 'Rouge et or : rupture.' : 'Red and gold: sold out.' }}</p>

  <!-- On the desk: a mug, and the mouse that does it all. -->
  <div class="s-o l-case-mug d-z3 d-scenery" :style="at(36, 374, 62, 90)">
    <svg viewBox="0 0 60 92">
      <path class="steam" d="M20 38c-9-9 7-14 0-27" /><path class="steam steam--b" d="M34 40c-9-9 7-14 0-30" />
      <path class="handle" d="M43 56c17-2 17 24-1 21" /><path class="cup" d="M6 46h40v32c0 8-6 12-12 12H18c-6 0-12-4-12-12z" />
    </svg>
  </div>
  <i class="s-o l-case-pad d-z3 d-scenery" :style="at(490, 450, 156, 62)" />
  <div class="s-o l-case-mouse d-z4" :class="{ down: pressed }" :style="at(mouseX, 444, 46, 68, { turn: -8 })">
    <svg viewBox="0 0 46 68">
      <path class="body" d="M23 2C9 2 3 12 3 30v10c0 17 8 26 20 26s20-9 20-26V30C43 12 37 2 23 2z" />
      <path class="key" d="M22 3C10 3 4.500 12 4.500 28H22z" />
      <path class="seam" d="M23 3v26M4 29h38" /><rect class="wheel" x="20" y="10" width="6" height="12" rx="3" />
    </svg>
  </div>

  <!-- The file on its way: both edges light up, and the shape goes across. -->
  <div class="s-o l-case-ghost d-zm" :class="{ on: is('print') }" :style="at(BOX[0] + 120, BOX[1] + 160, 0, 0)"><span><svg viewBox="-12 -20 236 74"><path :d="ARM" /></svg></span></div>
  <i class="s-o s-glow l-case-edge d-z3 d-scenery" :style="at(644, 190, 6, 130, { show: is('print') })" />
  <i class="s-o s-glow l-case-edge l-case-edge--in d-z3 d-scenery" :style="at(663, 230, 6, 130, { show: is('print') })" />
  <i class="s-o s-wave l-case-wave d-z3 d-scenery" :class="{ on: is('print') }" :style="at(656, 276, 0, 0)" />

  <!-- At the point of action: the press, the snap when it all fits, the click. -->
  <div class="s-o l-case-ring d-z2 d-scenery" :class="{ on: span('grab', 'more') }" :style="at(...knob, 0, 0, { show: span('grab', 'more') })"><i /><i /></div>
  <div class="s-o l-case-snap d-z2 d-scenery" :class="{ on: is('fit') }" :style="at(...onStage('board'), 0, 0)"><i /><i /></div>
  <div class="s-o l-case-click d-z2 d-scenery" :class="{ on: is('print') }" :style="at(...GO, 0, 0)"><i /></div>
  <div class="s-o l-case-arrows d-z2 d-scenery" :style="at(knob[0], knob[1], 0, 0, { show: is('hover', 'grab', 'pull', 'more') })"><MoveHorizontal /></div>
  <Pointer class="l-case-pointer d-z2 d-scenery" :class="{ 'l-case-pointer--held': span('grab', 'fit') }" :x="pointer[0]" :y="pointer[1]" :down="pressed" color="#f4f5f5" />
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check, Layers, MoveHorizontal, Printer, TriangleAlert } from '@lucide/vue'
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
const BOX: [number, number, number, number] = [142, 16, 496, 382]
/** The print button, on the stage. */
const GO: [number, number] = [BOX[0] + 406, BOX[1] + 275]
// The outline of an arm, for what is drawn flat.
const ARM = 'M0 0H145C175 0 195 17 215 46Q217 62 201 56C181 35 170 21 145 20H0Z'
const TRIES = [
  [8, 70, -3, 0.46, '#d9dde3'], [14, 56, 5, 0.34, '#f08a24'], [6, 45, -7, 0.5, '#4d7cf3'], [50, 62, 8, 0.3, '#d9dde3'], [20, 26, -2, 0.42, '#2fa883'], [30, 12, 12, 0.28, '#8b5fe0'],
] as const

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
const play = computed(() => (fits.value ? (fr.value ? '+0,3 mm' : '+0.3 mm') : `−${LONG - mm.value} mm`))
const said = computed(() => (span('print', 'done') ? 2 : fits.value ? 1 : 0))
const grams = computed(() => Math.round((mm.value / LONG) * 7))
const parts = computed(() => (fr.value ? [['Coque', '4 g'], ['Couvercle', '3 g'], ['Vis M2 × 6', '×2']] : [['Shell', '4 g'], ['Lid', '3 g'], ['M2 × 6 screw', '×2']]))
const spools = computed(() => [
  { name: fr.value ? 'Rouge' : 'Red', colour: '#8a3a3a' },
  { name: fr.value ? 'Or' : 'Gold', colour: '#8a7038' },
])

const idle = computed(() => is('short', 'hover', 'grab', 'pull', 'more', 'fit', 'close'))
const left = computed(() => {
  if (idle.value) return fr.value ? 'PETG jaune' : 'Yellow PETG'
  if (is('print')) return fr.value ? 'reste 2 h 58' : '2 h 58 left'
  if (is('layers') || pct.value < 100) return fr.value ? 'reste 1 h 07' : '1 h 07 left'
  return fr.value ? 'Fini. Jaune.' : 'Done. Yellow.'
})

const knob = computed(() => onStage('knob'))
const pressed = computed(() => is('grab', 'pull', 'more', 'print'))
const pointer = computed<[number, number]>(() => {
  if (span('hover', 'fit')) return knob.value
  if (is('close', 'print')) return GO
  if (is('layers')) return [GO[0] - 30, GO[1] + 46]
  if (is('done')) return [GO[0] - 70, GO[1] + 60]
  if (is('reset')) return [BOX[0] + 312, BOX[1] + 288]
  return [BOX[0] + 285, BOX[1] + 300]
})
// The mouse on its pad goes where the pointer goes, much less far.
const mouseX = computed(() => 530 + (pointer.value[0] - BOX[0] - 250) * 0.22)
</script>
