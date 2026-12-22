<!-- The boards, and the case that closes around them. -->
<template>
  <div class="s-o d-floor" :style="at(150, 330, 700, 170)" />
  <svg class="s-o d-holo" viewBox="0 0 700 500" :style="at(150, 6, 700, 500)">
    <g :class="{ picked: solid }" :style="move(shell ? 0 : 60)"><g :class="{ gone: !shell && !solid }"><path class="skin" :d="box(350, 262, 150, 50)" /><path :d="edges(350, 262, 150, 50)" /></g></g>
    <g :style="move(0)"><path class="chip" :d="box(350, 236, 120, 8)" /><path :d="edges(350, 236, 120, 8)" /><path class="hot" :d="box(320, 218, 34, 14)" /><path :d="edges(320, 218, 34, 14)" /><path :d="box(400, 232, 22, 20)" /><path :d="edges(400, 232, 22, 20)" /><path d="M300 262l30 15M286 254l8 4" /></g>
    <g :class="{ picked: solid }" :style="move(lid)"><g :class="{ gone: is('boards') }"><path class="skin" :d="box(350, 214, 150, 44)" /><path :d="edges(350, 214, 150, 44)" /><path d="M322 200l28-14 28 14-28 14z" /></g></g>
    <path class="scan" :class="{ on: is('print') }" d="M190 214l160-80 160 80-160 80z" />
  </svg>
  <div class="s-o d-tag" :style="at(160, 330, undefined, undefined, { show: is('shell', 'lid') })">{{ fr ? '1,2 mm de jeu' : '1.2 mm to spare' }}</div>
  <div class="s-o d-tag on" :style="at(160, 330, undefined, undefined, { show: solid })">{{ fr ? 'Prêt à imprimer' : 'Ready to print' }}</div>
  <Hand :x="is('lid') ? 560 : is('close') ? 560 : 720" :y="is('lid') ? 40 : is('close') ? 128 : 200" :pinch="is('lid', 'close')" :size="210" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import Hand from '../../stage/Hand.vue'

const { is, span, fr } = useScene()
const move = (y: number) => ({ transform: `translate(0px, ${y}px)` })
const shell = computed(() => span('shell'))
const solid = computed(() => is('close', 'print'))
const lid = computed(() => (is('boards') ? -150 : is('close', 'print') ? 0 : is('lid') ? -84 : -110))

/** A box seen from above one corner: the middle of its top, half its width, its height. */
const box = (x: number, y: number, w: number, h: number) => `M${x - w} ${y}l${w} ${-w / 2}l${w} ${w / 2}v${h}l${-w} ${w / 2}l${-w} ${-w / 2}z`
const edges = (x: number, y: number, w: number, h: number) => `M${x - w} ${y}l${w} ${w / 2}l${w} ${-w / 2}M${x} ${y + w / 2}v${h}`
</script>
