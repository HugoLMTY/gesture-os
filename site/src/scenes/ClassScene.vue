<template>
  <i class="s-o d-halo d-follow d-scenery" style="--fx: 10; --fy: 7" :style="at(250, 0, 500, 500)" />
  <svg class="s-o d-model d-z2" viewBox="0 0 400 440" :style="at(300, 20, 400, 440)">
    <ellipse class="d-model__shade" cx="200" cy="404" :rx="apart ? 150 : 128" ry="20" />
    <g v-for="(p, i) in PARTS" :key="i" :class="{ picked: i === 1 && is('pick', 'turn') }" :style="{ transform: `translate(${i === 1 && is('pick', 'turn') ? 34 : 0}px, ${apart ? p.far : p.near}px)` }">
      <path class="s-house__left" :d="`M60 70l140 64v${p.h}L60 ${70 + p.h}z`" /><path class="s-house__right" :d="`M340 70L200 134v${p.h}l140-64z`" />
      <path class="s-house__top" d="M200 6l140 64-140 64L60 70z" /><path v-if="p.art" class="d-model__art" :d="p.art" />
    </g>
  </svg>
  <div v-for="(l, i) in labels" :key="l" class="s-o d-label d-z2" :class="{ on: i === 2 && is('pick', 'turn') }" :style="at(196, 74 + i * 102, undefined, undefined, { show: apart })">{{ l }}</div>
  <Hand class="d-z3" :x="spread ? -40 : 190" :y="is('spread') ? 130 : 170" :size="230" mirror :show="!is('pick', 'turn')" />
  <Hand class="d-z3" :x="is('pick') ? 596 : is('turn') ? 616 : spread ? 800 : 590" :y="is('pick') ? 196 : is('turn') ? 186 : is('spread') ? 130 : 170" :pinch="is('pick', 'turn')" :size="230" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../stage/beats'
import { useScene } from '../stage/scene'
import Hand from '../stage/Hand.vue'

const { is, fr } = useScene()
const PARTS = [
  { near: 214, far: 262, h: 30, art: '' },
  { near: 176, far: 174, h: 38, art: 'M200 30l50 23-50 23-50-23zM120 66l34 16-34 16M280 66l-34 16 34 16' },
  { near: 150, far: 86, h: 26, art: 'M130 70l70-32 70 32-70 32z' },
  { near: 128, far: 0, h: 22, art: '' },
]
const apart = computed(() => is('spread', 'show', 'pick', 'turn'))
const spread = computed(() => is('spread', 'show'))
const labels = computed(() => (fr.value ? ['Le toit', 'La charpente', 'Les pièces', 'Les fondations'] : ['Roof', 'Frame', 'Rooms', 'Foundations']))
</script>
