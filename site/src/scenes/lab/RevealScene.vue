<!-- The finished pair on the television, turned with a gamepad. Everything it does is blacked out. -->
<template>
  <div class="s-o d-tv l-tv" :style="at(...box)"><Set v-model:marks="marks" :build="reveal" :beat="beat" /></div>
  <div v-for="t in TAGS" :key="t[0]" class="s-o d-tag" :style="at(...spot(t[0], t[1], t[2]), undefined, undefined, { show: is('tags') })"><i class="d-ink" :style="{ width: `calc(var(--u) * ${t[3]})` }" /></div>
  <svg class="s-o d-gamepad" viewBox="0 0 200 130" :style="at(400, 382, 200, 130)">
    <path class="d-gamepad__body" d="M52 14h96c24 0 38 18 42 44l7 38c5 28-24 38-40 18l-18-22H61l-18 22C27 134-2 124 3 96l7-38c4-26 18-44 42-44z" />
    <path d="M52 38v24M40 50h24" />
    <circle class="d-gamepad__well" cx="76" cy="74" r="13" />
    <circle class="d-gamepad__stick" cx="76" cy="74" r="8" :style="{ transform: `translateX(${is('left') ? 9 : is('right') ? -9 : 0}px)` }" />
    <circle class="d-gamepad__a" :class="{ on: is('lit', 'tags') }" cx="146" cy="60" r="10" /><circle cx="146" cy="34" r="5" /><circle cx="124" cy="50" r="5" />
  </svg>
</template>

<script setup lang="ts">
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import { useMarks } from './marks'
import { reveal } from './sets'
import Set from './three/Set.vue'

const { is, beat } = useScene()
const box: [number, number, number, number] = [205, 14, 590, 340]
const { marks, spot } = useMarks(box)
const TAGS: [string, number, number, number][] = [['a', -80, -60, 110], ['b', -40, -74, 80], ['c', -60, 76, 130]]
</script>
