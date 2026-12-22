<!-- Two real projects before their time, shown as files someone forgot to lock. The second one says nothing but its name. -->
<template>
  <div v-for="(f, i) in files" :key="f.name" class="s-o d-file" :class="{ cut: is('cut'), top: !i }" :style="i ? at(away ? 190 : 214, away ? 24 : 34, 640, 450, { turn: away ? 1 : 3 }) : at(away ? -120 : 180, 24, 640, 450, { turn: away ? -9 : -1, show: !span('second') })">
    <div class="s-o d-file__peek" :class="{ clear: !i && is('peek', 'slide') }" :style="at(0, 160, 640, 290)"><Set :build="i ? pairPicture : benchPicture" beat="" picture /></div>
    <p class="s-o d-file__top" :style="at(34, 26)">{{ f.top }}</p>
    <b class="s-o d-file__name" :style="at(34, 56)">{{ f.name }}</b>
    <p v-if="!i" class="s-o d-file__line" :style="at(34, 134)">{{ fr ? 'Un établi 3D pour l’électronique' : 'A 3D workbench for electronics' }}</p>
    <template v-else><i class="s-o d-bar" :style="at(34, 136, 250, 24)" /><i class="s-o d-bar" :style="at(296, 136, 120, 24)" /></template>
    <i class="s-o d-bar" :style="at(f.open ? 620 : 30, 56, f.open ? 0 : 420, 66, { show: !f.open })" />
    <i v-if="!i" class="s-o d-bar" :style="at(peek ? 620 : 30, 134, peek ? 0 : 330, 28, { show: !peek })" />
    <div class="s-o d-stamp" :style="at(400, i ? 330 : 150, 210, 54, { show: f.stamp, turn: i ? -7 : 8, scale: f.stamp ? 1 : 1.6 })">{{ f.word }}</div>
    <div class="s-o d-static" :style="at(0, 0, 640, 450, { show: is('cut') })"><b>{{ fr ? 'Signal perdu' : 'Signal lost' }}</b></div>
  </div>
  <Set class="d-set--over" :build="thief" :beat="beat" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import { benchPicture, pairPicture, thief } from './sets'
import Set from './three/Set.vue'

const { is, span, beat, fr } = useScene()
const away = computed(() => span('slide'))
const peek = computed(() => span('peek'))
const files = computed(() => [
  { name: 'TEARDOWN', top: fr.value ? 'DOSSIER 07 · NE PAS OUVRIR' : 'FILE 07 · DO NOT OPEN', open: span('name'), stamp: is('peek', 'slide'), word: fr.value ? 'PAS ENCORE SORTI' : 'NOT OUT YET' },
  { name: 'APERTURE', top: fr.value ? 'DOSSIER 08 · VRAIMENT PAS' : 'FILE 08 · REALLY, DON’T', open: span('second'), stamp: is('second', 'stay'), word: fr.value ? 'SANS COMMENTAIRE' : 'NO COMMENT' },
])
</script>
