<!-- Three real projects before their time, shown as files someone forgot to lock. A bare hand sweeps them away one by one. -->
<template>
  <div v-for="(f, i) in files" :key="f.name" class="s-o d-file" :class="{ cut: is('cut') }" :style="{ ...place(i), zIndex: 3 - i }">
    <div class="s-o d-file__peek" :class="{ clear: f.open && i < 2 }" :style="at(0, 160, 640, 290)"><Set :build="f.build" beat="" picture /></div>
    <p class="s-o d-file__top" :style="at(34, 26)">{{ f.top }}</p>
    <b class="s-o d-file__name" :style="at(34, 56)">{{ f.name }}</b>
    <p v-if="f.line" class="s-o d-file__line" :style="at(34, 134)">{{ f.line }}</p>
    <template v-else><i class="s-o d-bar" :style="at(34, 136, 250, 24)" /><i class="s-o d-bar" :style="at(296, 136, 120, 24)" /></template>
    <i class="s-o d-bar" :style="at(f.open ? 620 : 30, 56, f.open ? 0 : 420, 66, { show: !f.open })" />
    <i v-if="f.line" class="s-o d-bar" :style="at(f.open ? 620 : 30, 134, f.open ? 0 : 330, 28, { show: !f.open })" />
    <div class="s-o d-stamp" :style="at(400, i < 2 ? 150 : 330, 210, 54, { show: f.open, turn: i < 2 ? 8 : -7, scale: f.open ? 1 : 1.6 })">{{ f.word }}</div>
    <div class="s-o d-static" :style="at(0, 0, 640, 450, { show: is('cut') })"><b>{{ fr ? 'Signal perdu' : 'Signal lost' }}</b></div>
  </div>
  <Hand :x="hand[0]" :y="hand[1]" :size="210" :turn="is('sweep1', 'sweep2') ? -14 : 6" :show="!is('stay', 'cut')" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import Hand from '../../stage/Hand.vue'
import { benchPicture, casePicture, pairPicture } from './sets'
import Set from './three/Set.vue'

const { is, span, fr } = useScene()
/** How many files are gone. */
const gone = computed(() => (span('sweep2') ? 2 : span('sweep1') ? 1 : 0))
const place = (i: number) => {
  const rank = i - gone.value
  if (rank < 0) return at(-420, 60, 640, 450, { turn: -16, show: false })
  return at(180 + rank * 14, 24 + rank * 5, 640, 450, { turn: [-1, 2, 4][rank]! })
}
const hand = computed<[number, number]>(() => (is('sealed') ? [240, 90] : is('sweep1', 'sweep2') ? [230, 200] : is('last') ? [760, 240] : [730, 200]))
const files = computed(() => {
  const soon = fr.value ? 'PAS ENCORE SORTI' : 'NOT OUT YET'
  return [
    { name: 'TEARDOWN', build: benchPicture, open: span('teardown'), top: fr.value ? 'DOSSIER 07 · NE PAS OUVRIR' : 'FILE 07 · DO NOT OPEN', line: fr.value ? 'Un établi 3D pour l’électronique' : 'A 3D workbench for electronics', word: soon },
    { name: 'FOUNDRY', build: casePicture, open: span('foundry'), top: fr.value ? 'DOSSIER 08 · CELUI-LÀ NON PLUS' : 'FILE 08 · NOR THIS ONE', line: fr.value ? 'Le boîtier se dessine autour' : 'Draws the case around it', word: soon },
    { name: 'APERTURE', build: pairPicture, open: span('last'), top: fr.value ? 'DOSSIER 09 · VRAIMENT PAS' : 'FILE 09 · REALLY, DON’T', line: '', word: fr.value ? 'SANS COMMENTAIRE' : 'NO COMMENT' },
  ]
})
</script>
