<template>
  <i class="s-o d-glowlamp d-torch" :style="at(-140, -110, 620, 620, { show: !dim })" />
  <div class="s-o d-tv d-z1 d-scenery" :style="at(220, 20, 560, 330)">
    <div class="s-o s-wall" :style="at(0, 0, 560, 330)" />
    <div v-for="(tile, i) in TILES" :key="i" class="s-o s-tile" :class="[tile.kind, { off: tile.kind === 'lamp' && dim }]" :style="at(tile.box[0], tile.box[1], tile.box[2], tile.box[3], { scale: i === focus && !film ? 1.06 : 1, show: !film })">
      <b v-if="tile.kind === 'clock'">21:04</b>
      <svg v-else-if="tile.kind === 'lamp'" viewBox="0 0 40 40"><path d="M13 6h14l6 14H7zM20 20v13M13 34h14" /></svg>
      <svg v-else-if="tile.kind === 'film'" viewBox="0 0 40 40"><path d="M14 9l18 11-18 11z" /></svg>
      <svg v-else-if="tile.kind === 'sun'" viewBox="0 0 40 40"><path d="M28 24a12 12 0 1 1-12-15 10 10 0 0 0 12 15z" /></svg>
      <i v-for="w in tile.kind === 'agenda' ? [40, 86, 70] : []" v-else :key="w" class="s-ln" :style="{ width: `${w}%` }" />
    </div>
    <div class="s-o d-focus" :style="at(f[0] - 5, f[1] - 5, f[2] + 10, f[3] + 10, { show: !film })" />
    <div class="s-o d-film" :style="film ? at(0, 0, 560, 330) : at(290, 174, 250, 136, { show: false })"><i /><i /><i /><svg viewBox="0 0 560 330" preserveAspectRatio="none"><path d="M0 250l90-70 80 50 110-120 120 130 70-50 90 60v80H0z" /></svg></div>
  </div>
  <svg class="s-o d-sofa d-z3 d-scenery" viewBox="0 0 700 170" :style="at(150, 392, 700, 170)"><path d="M60 40a30 30 0 0 1 30-30h520a30 30 0 0 1 30 30v40h30a26 26 0 0 1 26 26v64H4v-64a26 26 0 0 1 26-26h30z" /><path class="line" d="M350 14v90M60 84v24h580V84" /></svg>
  <svg class="s-o d-pad d-z4" viewBox="0 0 120 80" :style="at(440, 372, 120, 80)"><path d="M34 14h52a26 26 0 0 1 26 23l4 24a13 13 0 0 1-23 9L80 56H40L27 70a13 13 0 0 1-23-9l4-24a26 26 0 0 1 26-23z" /><path class="line" d="M34 26v18M25 35h18" /><circle cx="78" cy="38" r="4" /><circle cx="90" cy="29" r="4" :class="{ on: is('lamp', 'film') }" /></svg>
  <i class="s-o d-glowlamp d-glowlamp--near d-torch" :style="at(-140, -110, 620, 620, { show: !dim })" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../stage/beats'
import { useScene } from '../stage/scene'

const { is, span } = useScene()
type Box = [number, number, number, number]
const TILES: { kind: string; box: Box }[] = [
  { kind: 'clock', box: [20, 20, 250, 138] }, { kind: 'sun', box: [286, 20, 119, 138] }, { kind: 'lamp', box: [421, 20, 119, 138] },
  { kind: 'agenda', box: [20, 174, 250, 136] }, { kind: 'film', box: [286, 174, 254, 136] },
]
const focus = computed(() => (is('home') ? 0 : is('right') ? 1 : is('aim', 'lamp') ? 2 : 4))
const f = computed(() => TILES[focus.value]!.box)
const film = computed(() => is('film', 'watch'))
const dim = computed(() => span('lamp'))
</script>
