<template>
  <div class="s-o d-floor" :style="at(150, 320, 700, 170)" />
  <svg class="s-o d-holo" viewBox="0 0 700 480" :style="at(150, 10, 700, 480)">
    <g :style="move(0, apart ? -84 : 0)"><g class="d-toast"><path d="M300 150c-16-34 116-34 100 0v64H300z" /><path d="M322 164h.1M352 150h.1M376 172h.1M340 184h.1" /></g></g>
    <g :style="move(apart ? -158 : 0, 0)"><path class="skin" d="M222 200c0-22 14-34 34-34h44v196h-78z" /><path d="M240 220v110M258 206v140" /></g>
    <g :style="move(apart ? 158 : 0, 0)"><path class="skin" d="M478 200c0-22-14-34-34-34h-44v196h78z" /><path d="M478 230h22v26h-22M460 206v140" /></g>
    <g :class="{ picked: is('pick', 'turn') }" :style="move(is('pick', 'turn') ? 40 : 0, is('pick', 'turn') ? -30 : 0)"><path class="skin" d="M300 196h100v120H300z" /><path class="hot" d="M312 214h76v14h-76v14h76v14h-76v14h76v14h-76" /></g>
    <g :style="move(0, apart ? 74 : 0)"><path class="skin" d="M236 344h228v26H236zM252 370v12h30v-12M418 370v12h30v-12" /><path d="M300 344l8-8 8 16 8-16 8 16 8-16 8 16 8-16 8 8" /></g>
  </svg>
  <div v-for="(l, i) in labels" :key="l" class="s-o d-tag" :class="{ on: i === 1 && is('pick', 'turn') }" :style="at([566, 306, 636][i]!, [72, 250, 388][i]!, undefined, undefined, { show: apart })">{{ l }}</div>
  <Hand :x="is('spread', 'show') ? 0 : 170" :y="190" :size="220" mirror :show="!is('pick', 'turn')" />
  <Hand :x="is('pick') ? 530 : is('turn') ? 550 : is('spread', 'show') ? 780 : 610" :y="is('pick', 'turn') ? 214 : 190" :pinch="is('pick', 'turn')" :size="220" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import Hand from '../../stage/Hand.vue'

const { is, fr } = useScene()
const move = (x: number, y: number) => ({ transform: `translate(${x}px, ${y}px)` })
const apart = computed(() => !is('whole'))
const labels = computed(() => (fr.value ? ['Le coupable', 'À garder', 'Ressort, à garder aussi'] : ['The culprit', 'Worth keeping', 'Spring, keep it too']))
</script>
