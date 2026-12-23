<template>
  <div v-for="s in SCREENS" :key="s.kind" class="s-o" :class="[s.kind, s.depth]" :style="at(...s.box)">
    <div class="s-o s-board" :style="at(0, 0, s.box[2], s.box[3])">
      <div v-for="(n, k) in NOTES" :key="k" class="s-o s-note" :style="[note(s, n), { background: n[3] }]"><i class="s-ln" /></div>
      <i class="s-o s-ping" :class="{ on: pinging }" :style="at(0.5 * s.box[2], 0.46 * s.box[3], 0, 0, { scale: s.zoom, show: pinging })"><i /><i /><i /></i>
      <div v-for="p in people" :key="p.id" class="s-o d-cursor" :style="cursor(s, p)">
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

// One board on three screens: what Ada does with the mouse shows on all of them, among the colleagues' pointers.
const { is, fr } = useScene()
type Screen = { kind: string; box: [number, number, number, number]; zoom: number; depth: string }
const SCREENS: Screen[] = [
  { kind: 'd-tv', box: [250, 24, 500, 320], zoom: 1, depth: 'd-z1 d-scenery' },
  { kind: 'd-tablet', box: [40, 250, 280, 190], zoom: 0.62, depth: 'd-z2 d-scenery' },
  { kind: 'd-phone', box: [770, 210, 170, 260], zoom: 0.6, depth: 'd-z3 d-scenery' },
]
type Note = [number, number, number, string]
const NOTES: Note[] = [
  [0.08, 0.12, -3, 'var(--primary)'], [0.4, 0.16, 2, 'var(--card)'], [0.72, 0.1, -2, 'var(--card)'], [0.66, 0.66, 2, 'var(--primary)'],
]
function note({ box: [, , w, h] }: Screen, [x, y, turn]: Note) {
  return at(x * w, y * h, 0.19 * w, 0.2 * h, { turn })
}

const pinging = computed(() => is('point', 'ping'))
// What Ada says is on every screen, under Ada's name, moved to the left where the screen is too narrow.
function say({ box: [, , w, h], zoom }: Screen) {
  const show = is('ping', 'talk')
  const scale = zoom * 1.25
  return at(Math.min(0.5 * w, w - 146 * scale - 8), 0.46 * h + 50 * zoom, undefined, undefined, { show, scale: show ? scale : scale * 0.6 })
}

type Point = [number, number]
// Where a pointer is, in parts of the board.
const people = computed((): { id: string; name: string; color: string; at: [number, number] }[] => [
  { id: 'ada', name: 'Ada', color: 'var(--s-coral)', at: is('meet') ? [0.2, 0.3] : [0.5, 0.46] },
  { id: 'lin', name: 'Lin', color: 'var(--s-blue)', at: is('meet') ? [0.8, 0.84] : is('talk') ? [0.68, 0.48] : [0.76, 0.76] },
  { id: 'sam', name: 'Sam', color: 'var(--s-mint)', at: is('talk') ? [0.38, 0.34] : [0.6, 0.26] },
])
// Ada's pointer is larger and whole, the two others are in the background.
function cursor({ box: [, , w, h], zoom }: Screen, p: (typeof people.value)[number]) {
  const acting = p.id === 'ada'
  const scale = zoom * (acting ? 1.25 : 1)
  return { ...at(p.at[0] * w, p.at[1] * h, undefined, undefined, { scale }), opacity: acting ? 1 : 0.4, zIndex: acting ? 41 : 40 }
}
</script>
