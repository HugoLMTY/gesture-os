<template>
  <div class="s-o d-tv d-z1 d-scenery" :style="at(180, 20, 560, 340)">
    <MapArt />
    <Win title="Log" :style="at(390, 200, 146, 118)"><p v-for="(w, i) in [84, 60, 72]" :key="i" class="s-row"><i class="s-ln" :style="{ width: `${w}%` }" /></p></Win>
    <Win :title="fr ? 'Calques' : 'Layers'" :style="at(396, 22, 140, 118)"><p v-for="l in fr ? ['Routes', 'Parcs', 'Tracé'] : ['Roads', 'Parks', 'Route']" :key="l" class="s-row"><span>{{ l }}</span><i class="s-toggle" /></p></Win>
  </div>
  <div class="s-o d-phone d-z3 d-scenery" :style="at(800, 176, 132, 250)">
    <div class="s-o s-wall" :style="at(0, 0, 132, 250)" />
    <i v-for="(c, k) in TONES" :key="k" class="s-o s-appicon" :style="[at(16 + (k % 3) * 36, 150 + Math.floor(k / 3) * 38, 28, 28), { background: c }]" />
  </div>
  <div class="s-o d-tablet d-z2 d-scenery" :style="at(36, 250, 200, 150)"><div class="s-shots"><i v-for="k in 6" :key="k" :class="{ on: k === 5 }" /></div></div>
  <i class="s-o s-wave d-z3 d-scenery" :class="{ on: is('land') }" :style="at(800, 270, 0, 0)" />
  <Win hot :title="fr ? 'Relais du port' : 'Harbour relay'" class="d-front d-lands" :class="{ 's-lift': is('lift', 'throw', 'back'), 'd-lands--on': is('land', 'rest') }" :style="win">
    <div class="s-score"><b>12</b><span>18:42</span><b>9</b></div><i class="s-gauge"><i /></i>
  </Win>
  <Hand class="d-z4" :x="hand[0]" :y="hand[1]" :pinch="is('lift', 'throw', 'back')" :size="230" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import MapArt from '../stage/MapArt.vue'
import Win from '../stage/Win.vue'
import { at } from '../stage/beats'
import { useScene } from '../stage/scene'
import Hand from '../stage/Hand.vue'

const { is, fr } = useScene()
const TONES = ['var(--s-blue)', 'var(--primary)', 'var(--s-coral)', 'var(--s-mint)', 'var(--s-violet)', 'var(--foreground)']
const win = computed(() => {
  if (is('lift')) return at(270, 130, 210, 112, { scale: 1.12, turn: -2 })
  if (is('throw')) return at(640, 170, 210, 112, { scale: 0.86, turn: 5 })
  if (is('land', 'rest')) return at(806, 192, 120, 104)
  if (is('back')) return at(480, 170, 210, 112, { scale: 1.05, turn: -3 })
  return at(216, 60, 210, 112)
})
const hand = computed<[number, number]>(() => {
  if (is('reach')) return [310, 90]
  if (is('lift')) return [330, 150]
  if (is('throw')) return [690, 180]
  if (is('land')) return [720, 290]
  if (is('rest')) return [640, 310]
  return is('back') ? [540, 190] : [420, 260]
})
</script>
