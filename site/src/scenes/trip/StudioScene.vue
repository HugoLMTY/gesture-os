<!-- Nour: a studio desk seen from above. A photo leaves the phone's grid and fills the empty frame of the page. -->
<template>
  <i class="s-o d-ev-desk d-z1 d-scenery" :style="at(26, 30, 948, 466)" />

  <!-- What says "studio": a fan of colour chips and a camera. -->
  <svg class="s-o d-ev-chips d-z2 d-scenery" viewBox="0 0 100 100" :style="at(312, 50, 96, 96)">
    <g v-for="(c, k) in ['#ef6a4c', '#ffb52e', '#2fa883', '#4d7cf3', '#8b5fe0']" :key="c" :transform="`rotate(${k * 19 - 40} 50 92)`">
      <rect x="39" y="12" width="22" height="86" rx="4" fill="#fff" />
      <rect x="42" y="15" width="16" height="50" rx="2" :fill="c" />
    </g>
    <circle cx="50" cy="90" r="3.5" fill="#3a2a35" />
  </svg>
  <svg class="s-o d-ev-camera d-z2 d-scenery" viewBox="0 0 110 80" :style="at(300, 392, 108, 79)">
    <path d="M6 20h24l9-13h28l9 13h28v54H6z" fill="#2b2f36" />
    <rect x="12" y="11" width="14" height="9" fill="#ef6a4c" />
    <circle cx="55" cy="47" r="23" fill="#565e69" />
    <circle cx="55" cy="47" r="15" fill="#15181a" />
    <circle cx="49" cy="41" r="4.5" fill="#cfe4fa" />
  </svg>

  <!-- The laptop from above: its screen, the hinge, the keys. -->
  <div class="s-o d-ev-deck d-z3 d-scenery" :style="at(416, 364, 528, 118)">
    <i v-for="k in 36" :key="k" class="d-ev-key" /><i class="d-ev-pad" />
  </div>
  <div class="s-o d-tablet d-ev-screen d-z3 d-scenery" :style="at(430, 56, 500, 300)">
    <div class="d-ev-page">
      <b class="s-o" :style="at(26, 22)">{{ fr ? 'Numéro d’été' : 'Summer issue' }}</b>
      <i class="s-o d-ev-rule" :style="at(26, 62, 448, 3)" />
      <div class="s-o d-ev-frame" :class="{ 'd-ev-frame--wait': is('cross') }" :style="at(26, 80, 220, 200)">
        <ImageIcon />
      </div>
      <div class="s-o d-ev-final" :style="at(26, 80, 220, 200, { show: is('placed') })"><Photo kind="hill" /></div>
      <i v-for="(w, k) in [200, 176, 196, 150]" :key="k" class="s-o s-ln" :style="at(272, 90 + k * 22, w, 8)" />
      <!-- The page takes the photo in: a caption and the rest of the column follow. -->
      <i class="s-o d-ev-caption" :style="at(272, 190, placed ? 120 : 0, 12, { show: placed })" />
      <i v-for="(w, k) in [196, 170, 188]" :key="`b${k}`" class="s-o s-ln" :style="at(272, 214 + k * 22, placed ? w : 0, 8, { show: placed })" />
    </div>
  </div>

  <div class="s-o d-phone d-ev-phone d-z3 d-scenery" :style="at(66, 58, 214, 404)">
    <b class="s-o" :style="at(16, 22)">Photos</b>
    <i class="s-o s-ln" :style="at(150, 30, 48, 8)" />
    <div v-for="(p, k) in GRID" :key="p" class="s-o d-ev-thumb" :class="{ 'd-ev-thumb--gone': k === 3 && !is('pick') }"
      :style="at(14 + (k % 2) * 98, 64 + Math.floor(k / 2) * 98, 88, 88)"><Photo :kind="p" /></div>
  </div>

  <!-- Where the photo went: what tells the gesture on a still picture. -->
  <svg class="s-o d-ev-trail d-zm" :class="{ on: is('cross') }" viewBox="200 190 180 90" :style="at(200, 190, 180, 90)">
    <path d="M222 266C252 200 310 190 366 232" />
  </svg>
  <i class="s-o s-glow d-z3 d-scenery" :style="at(276, 130, 8, 250, { show: is('cross') })" />

  <div class="s-o d-ev-carry d-zm" :class="{ 'd-ev-carry--down': is('land') }" :style="card"><Photo kind="hill" /></div>
  <i class="s-o d-ev-tap d-zm" :class="{ on: held }" :style="at(finger[0], finger[1], 0, 0)" />
  <Pointer class="d-zm" touch :x="finger[0]" :y="finger[1]" :down="held" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Image as ImageIcon } from '@lucide/vue'
import Pointer from '../../stage/Pointer.vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import Photo from './Photo.vue'

const GRID = ['sea', 'portrait', 'leaf', 'hill', 'flower', 'city'] as const
const { is, fr } = useScene()
const placed = computed(() => is('placed'))
const held = computed(() => is('grab', 'cross', 'land'))
// Hidden whenever it changes place for the next loop: nothing is seen flying back.
const card = computed(() => {
  if (is('grab')) return at(170, 210, 104, 104, { turn: -5 })
  if (is('cross')) return at(306, 172, 124, 124, { turn: 6 })
  if (is('land')) return at(456, 136, 220, 200)
  if (is('placed')) return at(456, 136, 220, 200, { show: false })
  return at(176, 220, 88, 88, { show: false })
})
const finger = computed<[number, number]>(() =>
  is('grab') ? [224, 268] : is('cross') ? [368, 236] : is('land') ? [576, 250] : is('placed') ? [384, 342] : [240, 292],
)
</script>
