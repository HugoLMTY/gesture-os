<!-- A display case behind its rope, and a tall panel telling the story of what is inside: a sweep moves a century on, a
     pinch at the object draws its card out of it. -->
<template>
  <!-- the case, its light and the amphora -->
  <svg class="s-o d-am-case d-z2 d-scenery" viewBox="0 0 220 420" :style="at(165, 76, 220, 420)">
    <rect class="d-am-glass" x="20" y="14" width="180" height="270" />
    <path class="d-am-light" d="M92 20h36l50 244H42z" />
    <path class="d-am-shine" d="M34 30v96M46 30v52" />
    <path class="d-am-cap" d="M12 2h196v12H12z" />
    <ellipse class="d-am-base" cx="110" cy="268" rx="44" ry="9" />
    <g class="d-am-amphora" :class="{ on: open }" transform="translate(110 82)">
      <path class="d-am-handle" d="M-18 22C-62 22-60 70-40 82M18 22C62 22 60 70 40 82" />
      <path class="d-am-clay" d="M-25 2h50v10l-8 4v28c28 14 40 32 37 58-4 36-28 64-38 76l4 8h-40l4-8c-10-12-34-40-38-76-3-26 9-44 37-58V16l-8-4z" />
      <path class="d-am-band" d="M-50 84h100c3 9 4 17 2 28h-104c-2-11-1-19 2-28z" />
      <path class="d-am-key" d="M-42 104v-12h14v8h-7M-14 104v-12H0v8h-7M14 104v-12h14v8h-7" />
      <path class="d-am-rays" d="M-30 150l8 18M-10 154l3 22M10 154l-3 22M30 150l-8 18" />
    </g>
    <path class="d-am-plinth" d="M8 284h204v18H8zM22 302h176v116H22z" />
    <rect class="d-am-plate" x="80" y="320" width="60" height="26" rx="4" /><path class="d-am-plate__ink" d="M90 329h40M96 337h28" />
  </svg>
  <svg class="s-o d-am-rope d-z3 d-scenery" viewBox="0 0 280 110" :style="at(148, 396, 280, 110)">
    <path class="d-am-cord" d="M18 16C60 86 220 86 262 16" />
    <path class="d-am-post" d="M18 14v88M262 14v88M4 102h28M248 102h28" />
    <circle class="d-am-knob" cx="18" cy="12" r="9" /><circle class="d-am-knob" cx="262" cy="12" r="9" />
  </svg>

  <!-- the panel: a strip of centuries -->
  <svg class="s-o d-am-floor d-z1 d-scenery" viewBox="0 0 250 60" :style="at(470, 444, 250, 60)"><path class="d-am-foot" d="M112 6h26v44h50v8H62v-8h50z" /></svg>
  <div class="s-o d-tv d-am-panel d-z1 d-scenery" 
    :class="{ dim: open, rewind: is('look') }" :style="at(466, 52, 258, 396)">
    <svg viewBox="0 0 258 396">
      <path class="d-am-line" d="M42 44h174" />
      <circle v-for="(c, i) in cards" :key="c.year" class="d-am-dot" :class="{ on: i <= century }" :cx="42 + i * 87" cy="44" r="7" />
      <circle class="d-am-marker" :style="{ transform: `translate(${42 + century * 87}px, 44px)` }" r="15" />
      <g v-for="(c, i) in cards" :key="i" class="d-am-slide" :style="{ transform: `translate(${14 + (i - century) * 244}px, 74px)` }">
        <rect class="d-am-sheet" width="230" height="308" rx="14" />
        <g :class="`d-am-art d-am-art--${i}`">
          <rect x="12" y="12" width="206" height="130" rx="8" />
          <path :d="c.art" transform="translate(15 4) scale(0.87)" />
        </g>
        <text class="d-am-year" x="18" y="190">{{ c.year }}</text>
        <text class="d-am-what" x="18" y="220">{{ c.what }}</text>
        <path class="d-am-ink" d="M18 250h190M18 274h140" />
      </g>
    </svg>
  </div>
  <Camera :x="563" :y="18" :on="is('sweep', 'sweep2', 'card')" />

  <!-- the card, out of the object: a leader stays on it -->
  <svg class="s-o d-am-leader d-z2 d-scenery" viewBox="0 0 160 90" :style="at(292, 168, 160, 90, { show: open })">
    <path d="M10 76L150 12" /><circle cx="10" cy="76" r="8" />
  </svg>
  <div class="s-o d-am-card d-z2 d-scenery" :style="open ? at(424, 56, 340, 196) : at(105, 142, 340, 196, { scale: 0.2, show: false })">
    <b>{{ fr ? 'Amphore' : 'Amphora' }}</b>
    <em>{{ fr ? 'Athènes, v. 500 av. J.-C.' : 'Athens, about 500 BC' }}</em>
    <p>{{ fr ? 'Terre cuite peinte' : 'Painted terracotta' }}</p>
    <p>{{ fr ? 'Pour l’huile d’olive' : 'Made for olive oil' }}</p>
  </div>

  <i class="s-o d-am-pinched d-z4" :style="at(370, 294, 56, 56, { show: pinching, scale: pinching ? 1 : 1.8 })" />
  <Trail :x="664" :y="372" :show="is('sweep', 'sweep2')" />
  <Hand class="d-z4" :x="hand[0]" :y="hand[1]" :pinch="pinching" :size="200" :turn="is('sweep', 'sweep2') ? -18 : pinching ? -24 : 8" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import Hand from '../../stage/Hand.vue'
import Camera from './Camera.vue'
import Trail from './Trail.vue'

const { is, span, fr } = useScene()
const open = computed(() => is('card', 'read'))
// The pinch makes the card; once it is there, the hand lets go and goes home.
const pinching = computed(() => is('card'))
const century = computed(() => (is('look') ? 0 : span('sweep', 'back') ? 1 : 2))
const hand = computed<[number, number]>(() => {
  // Low on the panel: the century and its title stay in view.
  if (is('sweep', 'sweep2')) return [548, 356]
  if (pinching.value) return [352, 238]
  return [690, 336]
})
const cards = computed(() => [
  // a potter's wheel
  { year: fr.value ? '500 av. J.-C.' : '500 BC', what: fr.value ? 'Façonnée au tour' : 'Shaped on a wheel', art: 'M98 44h34v12c22 10 22 40-2 62h-30c-24-22-24-52-2-62zM66 122h98v10H66zM108 132v18M122 132v18M90 150h50' },
  // a ship
  { year: fr.value ? '400 av. J.-C.' : '400 BC', what: fr.value ? 'Partie en mer' : 'Shipped overseas', art: 'M46 112h138c-12 24-30 30-69 30s-57-6-69-30zM115 112V34M115 40c34 8 46 28 46 58h-46M115 50c-24 8-34 24-36 48h36M36 150q14-9 28 0t28 0 28 0 28 0 28 0' },
  // on the sea bed
  { year: fr.value ? '300 av. J.-C.' : '300 BC', what: fr.value ? 'Perdue au fond' : 'Lost on the sea bed', art: 'M36 40q14-9 28 0t28 0 28 0 28 0 28 0M78 122c-6-18 6-30 30-32l26-10 4-10 12 8-6 6 2 8c14 22 2 36-22 36zM36 142c30-14 50 6 82-2s44-10 76 0M160 70a4 4 0 1 0 .1 0M172 52a3 3 0 1 0 .1 0' },
])
</script>
