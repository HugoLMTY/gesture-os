<template>
  <div v-for="(s, i) in SCREENS" :key="i" class="s-o" :class="[s.kind, s.depth]" :style="at(...s.box)">
    <div class="s-o s-board" :style="at(0, 0, s.box[2], s.box[3])">
      <div v-for="(n, k) in NOTES" :key="k" class="s-o s-note" :style="[at(n[0] * s.box[2], n[1] * s.box[3] + (k === 3 && moved ? -0.3 * s.box[3] : 0), 0.19 * s.box[2], 0.2 * s.box[3], { turn: n[2], show: k < 4 || added }), { background: n[3] }]"><i class="s-ln" /></div>
      <i class="s-o s-ping" :class="{ on: is('ping') }" :style="at(0.5 * s.box[2], 0.46 * s.box[3], 0, 0, { scale: s.zoom, show: is('ping') })"><i /><i /><i /></i>
      <div v-for="p in people" :key="p.name" class="s-o d-cursor" :style="at(p.at[0] * s.box[2], p.at[1] * s.box[3], undefined, undefined, { scale: s.zoom })">
        <svg viewBox="0 0 20 22" :style="{ color: p.color }"><path d="M2 2l15 7.500-6.600 1.800L7 18z" /></svg><span :style="{ background: p.color }">{{ p.name }}</span>
      </div>
      <div class="s-o s-say" :style="say(s)">{{ fr ? 'on se retrouve là ?' : 'shall we meet here?' }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../stage/beats'
import { useScene } from '../stage/scene'

const { is, span, fr } = useScene()
const SCREENS: { kind: string; box: [number, number, number, number]; zoom: number; depth: string }[] = [
  { kind: 'd-tv', box: [250, 24, 500, 320], zoom: 1, depth: 'd-z1 d-scenery' },
  { kind: 'd-tablet', box: [40, 250, 280, 190], zoom: 0.62, depth: 'd-z2 d-scenery' },
  { kind: 'd-phone', box: [770, 210, 170, 260], zoom: 0.6, depth: 'd-z3 d-scenery' },
]
// What Ada says is on every screen, under Ada's name, moved to the left where the screen is too narrow.
function say({ box: [, , w, h], zoom }: (typeof SCREENS)[number]) {
  const show = is('ping', 'talk')
  const scale = zoom * 1.25
  return at(Math.min(0.5 * w, w - 146 * scale - 8), 0.46 * h + 50 * zoom, undefined, undefined, { show, scale: show ? scale : scale * 0.6 })
}
const NOTES: [number, number, number, string][] = [
  [0.08, 0.12, -3, 'var(--primary)'], [0.4, 0.16, 2, 'var(--card)'], [0.72, 0.1, -2, 'var(--card)'], [0.66, 0.66, 2, 'var(--primary)'], [0.12, 0.64, -2, 'var(--card)'],
]
const moved = computed(() => span('move'))
const added = computed(() => span('add'))
const people = computed(() => [
  { name: 'Ada', color: 'var(--s-coral)', at: is('meet') ? [0.2, 0.3] : is('ping', 'talk') ? [0.5, 0.46] : [0.36, 0.5] },
  { name: 'Lin', color: 'var(--s-blue)', at: is('meet') ? [0.8, 0.84] : moved.value ? [0.78, 0.46] : [0.76, 0.76] },
  { name: 'Sam', color: 'var(--s-mint)', at: is('meet', 'ping') ? [0.6, 0.26] : [0.22, 0.74] },
])
</script>
