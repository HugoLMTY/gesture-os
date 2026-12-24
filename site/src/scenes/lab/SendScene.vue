<!-- The circuit is held on the tablet, pushed over its edge to the phone, and stands on the real table: the phone goes
     around, it stays put. -->
<template>
  <!-- The lab's desk: a lamp, what is left in the printer, a coffee, a notebook. -->
  <div class="s-o l-send-shelf d-z1" :style="at(872, 92, 112, 96)">
    <i class="l-send-spool" /><i class="l-send-spool l-send-spool--empty" /><i class="l-send-plank" />
  </div>
  <svg class="s-o l-send-lamp d-z1" viewBox="0 0 150 330" :style="at(8, 118, 150, 330)">
    <ellipse class="light" cx="100" cy="318" rx="74" ry="12" />
    <path class="beam" d="M84 76 30 318h140L122 62z" />
    <path class="arm" d="M38 316 22 180 88 62" />
    <path class="shade" d="M70 54l26-30c22 2 38 20 38 40z" />
    <rect class="foot" x="14" y="310" width="52" height="12" rx="6" />
  </svg>
  <div class="s-o l-send-desk d-z1" :style="at(-200, 440, 1400, 100)" />
  <div class="s-o l-send-stand d-z2" :style="at(312, 376, 116, 74)" />
  <svg class="s-o l-send-book d-z2" viewBox="0 0 170 50" :style="at(446, 452, 170, 50)">
    <path class="pages" d="M22 6h132l12 34H6z" />
    <path class="lines" d="M34 16h50M30 24h52M26 32h40M100 16h44M102 24h46M106 32h34M89 8l2 30" />
    <path class="pen" d="M118 44l44-30" />
  </svg>
  <div class="s-o l-send-mug d-z2" :style="at(880, 374, 72, 96)">
    <svg viewBox="0 0 60 92">
      <path class="steam" d="M20 38c-9-9 7-14 0-27" />
      <path class="steam steam--b" d="M34 40c-9-9 7-14 0-30" />
      <path class="handle" d="M43 56c17-2 17 24-1 21" />
      <path class="cup" d="M6 46h40v32c0 8-6 12-12 12H18c-6 0-12-4-12-12z" />
    </svg>
  </div>

  <!-- The tablet: Teardown, in X-ray. -->
  <AppWindow class="s-o d-z2 l-send-tablet" :style="at(148, 56, 440, 320)" :project="fr ? 'Lunettes' : 'Glasses'" :view="2" :dock="['views', 'apart', 'xray', 'wires']" active="xray">
    <div class="l-send-view" :class="{ faded: gone }"><Set :build="xray" beat="" /></div>
    <b class="l-chip l-size l-send-size" :class="{ off: gone }">148 mm<span>{{ fr ? '2 fils' : '2 wires' }}</span></b>
    <i class="l-send-hole" :class="{ on: span('lift', 'cross') }" />
    <p class="l-send-sent" :class="{ on: span('place', 'nose') }"><b><Smartphone />{{ fr ? 'Envoyé sur le téléphone' : 'Sent to the phone' }}</b></p>
  </AppWindow>

  <!-- The phone: its camera on the table, the whole time. -->
  <i class="s-o l-send-shadow d-z2" :style="at(phone[0] + 6, 474, 200, 20)" />
  <div class="s-o d-phone l-phone l-send-phone d-z3" :style="at(phone[0], phone[1], 216, 430, { turn: phone[2] })">
    <Set v-model:marks="marks" :build="reality" :beat="beat" />
    <p class="l-send-track" :class="{ found: !is('plan') }">
      <span><ScanLine />{{ fr ? 'On cherche la table' : 'Looking for the table' }}</span>
      <span><Check />{{ fr ? 'Table trouvée' : 'Table found' }}</span>
    </p>
    <!-- The dimension hangs from the two ends of the frame, wherever the phone looks from. -->
    <svg class="l-send-cote" :class="{ on: span('place', 'near') }" viewBox="0 0 216 430"><path :d="cote.path" /></svg>
    <b class="l-send-mm" :class="{ on: span('place', 'near') }" :style="{ left: u(cote.x), top: u(cote.y) }">148 mm</b>
    <b class="l-send-fits" :class="{ on: is('nose') }"><Check />{{ fr ? 'Ça tient.' : 'It fits.' }}</b>
    <!-- Seen from above: the pair does not move, the phone does. -->
    <div class="l-send-radar" :class="{ on: span('place', 'nose') }">
      <Glasses />
      <i :style="{ rotate: `${around}deg` }"><em /></i>
    </div>
    <div class="l-send-foot">
      <span class="l-send-life" :class="{ on: span('place', 'nose') }">{{ fr ? 'Taille réelle' : 'Life size' }}</span>
      <i class="l-send-shutter" />
    </div>
    <i class="l-send-bump" :class="{ on: is('place') }" />
  </div>

  <!-- Which way the phone goes. -->
  <svg class="s-o l-send-turn d-z3" viewBox="0 0 60 120" :style="at(584, 366, 44, 88, { show: is('walk') })"><path d="M50 8C16 26 8 70 22 104M8 92l15 14 8-20" /></svg>
  <svg class="s-o l-send-turn d-z3" viewBox="0 0 60 120" :style="at(876, 232, 44, 88, { show: is('near') })"><path d="M10 8c34 18 42 62 28 96M52 92l-15 14-8-20" /></svg>

  <!-- The two edges it goes through, and the rings as it passes. -->
  <i class="s-o s-glow l-send-edge d-z2" :style="at(585, 92, 9, 250, { show: span('drag', 'cross') || is('back') })" />
  <i class="s-o s-glow l-send-edge l-send-edge--answer d-z3" :style="at(631, 92, 9, 250, { show: span('drag', 'cross') || is('back') })" />
  <i class="s-o s-wave l-send-wave d-z2" :class="{ on: is('cross', 'back') }" :style="at(590, 214, 0, 0)" />
  <i class="s-o s-wave l-send-wave l-send-wave--in d-z3" :class="{ on: is('cross', 'back') }" :style="at(636, 214, 0, 0)" />

  <!-- The view, in hand. -->
  <div class="s-o l-send-card d-z3" :class="{ up: is('lift', 'drag', 'cross'), home: is('press') }" :style="card">
    <Set :build="xray" beat="" picture />
    <span>{{ fr ? 'Lunettes' : 'Glasses' }} · 148 mm</span>
  </div>

  <div v-for="n in 3" :key="n" class="s-o l-send-trail d-z3" :class="`l-send-trail--${n}`" :style="at(finger[0], finger[1], 0, 0, { show: is('drag', 'cross', 'back') })"><i /></div>
  <div class="s-o l-send-hold d-z2" :class="{ on: is('press') }" :style="at(360, 214, 0, 0, { show: is('press') })">
    <svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" /></svg>
  </div>
  <div class="s-o l-send-tap d-z2" :class="{ on: is('lift') }" :style="at(372, 204, 0, 0)"><i /><i /></div>
  <Pointer class="l-send-finger d-z3" touch :x="finger[0]" :y="finger[1]" :down="is('press', 'lift', 'drag', 'cross', 'back')" :show="!is('place', 'walk', 'near', 'nose')" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Check, Glasses, ScanLine, Smartphone } from '@lucide/vue'
import { at } from '../../stage/beats'
import Pointer from '../../stage/Pointer.vue'
import { useScene } from '../../stage/scene'
import AppWindow from './AppWindow.vue'
import { xray } from './sets'
import { reality } from './sets/send'
import Set from './three/Set.vue'
import { useMarks } from './marks'

const { is, span, beat, fr } = useScene()
const u = (n: number) => `calc(var(--u) * ${n})`
// The view has left the tablet.
const gone = computed(() => span('lift'))

const PHONE: Record<string, [number, number, number]> = { walk: [622, 46, -6], near: [648, 26, 6] }
const phone = computed(() => PHONE[beat.value] ?? ([636, 30, 0] as [number, number, number]))
const AROUND: Record<string, number> = { walk: -43, near: 41, nose: 7 }
const around = computed(() => AROUND[beat.value] ?? 0)

// Marks come in fractions of the phone's picture; the overlay is drawn in units of the stage.
const { marks, spot } = useMarks([0, 0, 216, 430])
const cote = computed(() => {
  const [ax, ay] = spot('left')
  const [bx, by] = spot('right')
  if (!marks.value.left) return { path: '', x: 108, y: 300 }
  const low = Math.min(Math.max(ay, by) + 34, 320)
  return { path: `M${ax} ${ay + 4}L${ax} ${low + 6}M${bx} ${by + 4}L${bx} ${low + 6}M${ax} ${low}L${bx} ${low}`, x: (ax + bx) / 2, y: low }
})

// The card is 220 × 160, placed by its middle. At twice its size it lies exactly over the tablet's view.
const held = (x: number, y: number, scale: number, turn = 0, show = true) => at(x - 110, y - 80, 220, 160, { scale, turn, show })
const card = computed(() => {
  if (is('lift')) return held(374, 204, 1.2, -4)
  if (is('drag')) return held(500, 204, 1, 5)
  if (is('cross')) return held(628, 212, 0.95, 8)
  if (is('place', 'walk', 'near', 'nose')) return held(744, 262, 0.5, 0, false)
  if (is('back')) return held(368, 214, 1.45)
  return held(368, 214, 1.45, 0, false)
})
const FINGER: Record<string, [number, number]> = { plan: [446, 344], press: [360, 214], lift: [372, 204], drag: [526, 196], cross: [658, 206], back: [368, 216] }
const finger = computed(() => FINGER[beat.value] ?? ([744, 262] as [number, number]))
</script>
