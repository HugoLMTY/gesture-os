<!-- Nour: an editing desk seen from above. A clip leaves the phone's list and takes its length in the computer's timeline. -->
<template>
  <i class="s-o d-ev-desk d-z1 d-scenery" :style="at(26, 30, 948, 466)" />

  <!-- What says "film": a clapperboard and headphones. -->
  <svg class="s-o d-ev-clap d-z2 d-scenery" viewBox="0 0 110 100" :style="at(302, 46, 112, 102)">
    <path class="d-ev-rim" d="M8 40h94v54H8z" fill="#2b2f36" />
    <path d="M18 62h74M18 78h46" fill="none" stroke="#fff" stroke-width="3" />
    <g transform="rotate(-15 8 38)">
      <path class="d-ev-rim" d="M8 22h94v17H8z" fill="#2b2f36" />
      <path d="M20 22h14L24 39H10zM48 22h14L52 39H38zM76 22h14L80 39H66z" fill="#fff" />
    </g>
    <circle cx="12" cy="40" r="4" fill="#ef6a4c" />
  </svg>
  <svg class="s-o d-ev-phones d-z2 d-scenery" viewBox="0 0 110 90" :style="at(304, 390, 112, 92)">
    <path d="M18 60C10 -4 100 -4 92 60" fill="none" stroke="#2b2f36" stroke-width="10" />
    <path class="d-ev-rim" d="M8 48h24v38H18C10 86 8 76 8 67zM102 48H78v38h14c8 0 10-10 10-19z" fill="#ef6a4c" />
    <path d="M32 52h7v30h-7zM71 52h7v30h-7z" fill="#2b2f36" />
  </svg>

  <!-- The laptop from above: its screen, the hinge, the keys. -->
  <div class="s-o d-ev-deck d-z3 d-scenery" :style="at(416, 364, 528, 118)">
    <i v-for="k in 36" :key="k" class="d-ev-key" /><i class="d-ev-pad" />
  </div>
  <div class="s-o d-tablet d-ev-screen d-z3 d-scenery" :style="at(430, 56, 500, 300)">
    <div class="d-ev-editor">
      <!-- The bin and the settings, on each side of the monitor. -->
      <template v-for="x in [18, 390]" :key="x">
        <i class="s-o d-ev-panel" :style="at(x, 14, 92, 134)" />
        <i v-for="(w, k) in [66, 48, 58, 40]" :key="k" class="s-o s-ln" :style="at(x + 12, 30 + k * 28, w, 9)" />
      </template>
      <div class="s-o d-ev-monitor" :style="at(128, 14, 244, 134)">
        <Shot kind="sea" class="s-o" :style="at(4, 4, 236, 126)" />
        <Shot kind="hill" class="s-o" :style="at(4, 4, 236, 126, { show: inserted })" />
      </div>
      <PlayIcon class="s-o d-ev-go" :style="at(198, 155, 18, 18)" />
      <span class="s-o d-ev-time" :style="at(228, 156)">{{ time }}</span>

      <!-- The timeline: a ruler, the pictures, the sound, the playhead. -->
      <div class="s-o d-ev-line" :style="at(10, 178, 480, 114)">
        <i v-for="k in 16" :key="k" class="s-o d-ev-tick" :style="at(k * 29, 4, 2, k % 4 ? 5 : 9)" />
        <div class="s-o d-ev-cut" :style="at(6, 16, 148, 62)"><Shot v-for="n in 3" :key="n" kind="sea" /></div>
        <div class="s-o d-ev-sound" :style="at(6, 82, 148, 26)"><i v-for="(h, k) in WAVE" :key="k" :style="{ height: `${h}%` }" /></div>
        <i class="s-o d-ev-slot-in" :style="at(158, 16, 130, 62, { show: is('cross') })" />
        <div class="s-o d-ev-cut d-ev-cut--new" :style="at(158, 16, 130, 62, { show: is('placed') })"><Shot v-for="n in 3" :key="n" kind="hill" /></div>
        <div class="s-o d-ev-sound" :style="at(158, 82, 130, 26, { show: inserted })"><i v-for="(h, k) in WAVE.slice(2)" :key="k" :style="{ height: `${h}%` }" /></div>
        <!-- What comes after makes room, then stays there. -->
        <div class="s-o d-ev-cut" :class="{ 'd-ev-back': is('pick') }" :style="at(after, 16, 130, 62)"><Shot v-for="n in 3" :key="n" kind="city" /></div>
        <div class="s-o d-ev-sound" :class="{ 'd-ev-back': is('pick') }" :style="at(after, 82, 130, 26)">
          <i v-for="(h, k) in WAVE.slice(1)" :key="k" :style="{ height: `${h}%` }" />
        </div>
        <i class="s-o d-ev-head" :class="{ 'd-ev-run': is('placed') }" :style="at(head, 2, 3, 108)" />
      </div>
    </div>
    <!-- The handoff: the edge that receives lights up, and the crossing rings. -->
    <i class="s-o s-glow" :style="at(-4, 20, 14, 260, { show: crossing })" />
    <i class="s-o s-wave" :class="{ on: is('cross') }" :style="at(0, 170, 0, 0)" />
  </div>

  <div class="s-o d-phone d-ev-phone d-z3 d-scenery" :style="at(66, 58, 214, 404)">
    <b class="s-o d-ev-head-title" :style="at(16, 22)">Clips</b>
    <i class="s-o s-ln" :style="at(150, 32, 48, 8)" />
    <Clip v-for="(c, k) in CLIPS" :key="c.kind" class="s-o" :class="{ 'd-ev-gone': k === 1 && !is('pick') }" :kind="c.kind" :length="c.length"
      :style="at(14, 66 + k * 108, 186, 100)" />
    <i class="s-o s-glow" :style="at(200, 90, 14, 260, { show: crossing })" />
    <i class="s-o s-wave" :class="{ on: is('cross') }" :style="at(214, 180, 0, 0)" />
  </div>

  <!-- Where the clip comes from: what tells the gesture on a still picture. -->
  <svg class="s-o d-ev-trail d-zm" :class="{ on: is('cross') }" viewBox="220 200 100 90" :style="at(220, 200, 100, 90)">
    <path d="M232 280C270 274 268 234 306 224" />
  </svg>

  <div class="s-o d-ev-carry d-zm" :class="{ 'd-ev-carry--down': is('land', 'placed') }" :style="card">
    <Clip kind="hill" :length="CLIPS[1].length" />
    <div class="d-ev-cut"><Shot v-for="n in 3" :key="n" kind="hill" /></div>
  </div>
  <i class="s-o d-ev-tap d-zm" :class="{ on: held }" :style="at(finger[0], finger[1], 0, 0)" />
  <Pointer class="d-zm" touch :x="finger[0]" :y="finger[1]" :down="held" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Play as PlayIcon } from '@lucide/vue'
import Pointer from '../../stage/Pointer.vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import Clip from './Clip.vue'
import Shot from './Shot.vue'

const CLIPS = [
  { kind: 'sea', length: '0:08' },
  { kind: 'hill', length: '0:12' },
  { kind: 'city', length: '0:05' },
] as const
// The height of each stroke of a soundtrack, in percent.
const WAVE = [30, 62, 44, 80, 36, 58, 90, 48, 66, 28, 74, 52, 38, 64]

const { is } = useScene()
const inserted = computed(() => is('land', 'placed'))
const held = computed(() => is('grab', 'cross', 'land'))
const crossing = computed(() => is('grab', 'cross'))
const after = computed(() => (is('cross', 'land', 'placed') ? 292 : 158))
const head = computed(() => (is('placed') ? 270 : is('land') ? 162 : is('cross') ? 155 : 96))
const time = computed(() => (is('placed') ? '00:18' : is('cross', 'land') ? '00:08' : '00:05'))
// Hidden whenever it changes place for the next loop: nothing is seen flying back.
const card = computed(() => {
  if (is('grab')) return at(120, 196, 156, 90, { turn: -5 })
  if (is('cross')) return at(298, 188, 124, 76, { turn: 6 })
  if (is('land')) return at(598, 250, 130, 62)
  if (is('placed')) return at(598, 250, 130, 62, { show: false })
  return at(80, 232, 186, 100, { show: false })
})
const finger = computed<[number, number]>(() =>
  is('grab') ? [164, 260] : is('cross') ? [328, 244] : is('land') ? [640, 298] : is('placed') ? [352, 366] : [138, 304],
)
</script>
