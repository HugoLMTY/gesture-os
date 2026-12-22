<template>
  <div v-for="s in SCREENS" :key="s.kind" class="s-o" :class="[s.kind, s.depth, { 'd-mine': s.owner === who }]" :style="at(...s.box)">
    <div class="s-o s-board" :style="at(0, 0, s.box[2], s.box[3])">
      <div v-for="(n, k) in NOTES" :key="k" class="s-o s-note" :class="{ 's-lift': lifted(s, k) }" :style="[note(s, n, k), { background: n[3] }]"><i class="s-ln" /></div>
      <i class="s-o s-ping" :class="{ on: pinging }" :style="at(0.5 * s.box[2], 0.46 * s.box[3], 0, 0, { scale: s.zoom, show: pinging })"><i /><i /><i /></i>
      <div v-if="s.owner === 'sam'" class="s-o d-press" :class="{ on: who === 'sam' && is('press') }" :style="at(0.22 * s.box[2] - 34, 0.74 * s.box[3] - 34, 68, 68, { show: who === 'sam' && is('press') })">
        <svg viewBox="-50 -50 100 100"><circle r="44" pathLength="100" /></svg>
      </div>
      <div v-for="p in people" :key="p.id" class="s-o d-cursor" :class="{ 'd-cursor--finger': p.id === 'sam' && who === 'sam' && s.owner === 'sam' }" :style="cursor(s, p)">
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

// One board on three screens. Who is chosen says whose pointer acts, and whose screen it is: what they do shows there
// first, and on the two others a beat later.
const { is, span, who, fr } = useScene()
type Screen = { kind: string; box: [number, number, number, number]; zoom: number; depth: string; owner?: string }
const SCREENS: Screen[] = [
  { kind: 'd-tv', box: [250, 24, 500, 320], zoom: 1, depth: 'd-z1 d-scenery', owner: 'lin' },
  { kind: 'd-tablet', box: [40, 250, 280, 190], zoom: 0.62, depth: 'd-z2 d-scenery' },
  { kind: 'd-phone', box: [770, 210, 170, 260], zoom: 0.6, depth: 'd-z3 d-scenery', owner: 'sam' },
]
type Note = [number, number, number, string]
const NOTES: Note[] = [
  [0.08, 0.12, -3, 'var(--primary)'], [0.4, 0.16, 2, 'var(--card)'], [0.72, 0.1, -2, 'var(--card)'], [0.66, 0.66, 2, 'var(--primary)'], [0.12, 0.64, -2, 'var(--primary)'],
]
// Lin's note is the fourth, Sam's the fifth.
const lifted = ({ owner }: Screen, k: number) => k === 3 && who.value === 'lin' && owner === who.value && is('take', 'carry')
function note(s: Screen, [x, y, turn]: Note, k: number) {
  const { box: [, , w, h], owner } = s
  const mine = owner === who.value
  const moved = k === 3 && who.value === 'lin' && span(mine ? 'carry' : 'echo')
  const show = k < 4 || (who.value === 'sam' && span(mine ? 'added' : 'shared'))
  return at(x * w, (y - (moved ? 0.3 : 0)) * h, 0.19 * w, 0.2 * h, { turn, show, scale: lifted(s, k) ? 1.14 : 1 })
}

const pinging = computed(() => who.value === 'ada' && is('point', 'ping'))
// What Ada says is on every screen, under Ada's name, moved to the left where the screen is too narrow.
function say({ box: [, , w, h], zoom }: Screen) {
  const show = who.value === 'ada' && is('ping', 'talk')
  const scale = zoom * 1.25
  return at(Math.min(0.5 * w, w - 146 * scale - 8), 0.46 * h + 50 * zoom, undefined, undefined, { show, scale: show ? scale : scale * 0.6 })
}

type Point = [number, number]
// Where a pointer is, in parts of the board: its own gesture when it is chosen, else out of the way.
function ada(): Point {
  if (who.value === 'ada') return is('meet') ? [0.2, 0.3] : [0.5, 0.46]
  return who.value === 'sam' ? [0.5, 0.3] : [0.36, 0.5]
}
function lin(): Point {
  if (who.value === 'lin') return is('free') ? [0.56, 0.66] : is('take') ? [0.76, 0.76] : [0.76, 0.46]
  if (who.value === 'ada') return is('meet') ? [0.8, 0.84] : is('talk') ? [0.68, 0.48] : [0.76, 0.76]
  return [0.76, 0.76]
}
function sam(): Point {
  // Off the new note once it is there, or the finger would hide it.
  if (who.value === 'sam') return is('free') ? [0.34, 0.42] : is('press') ? [0.22, 0.74] : [0.4, 0.74]
  return who.value === 'ada' && is('talk') ? [0.38, 0.34] : [0.6, 0.26]
}
const people = computed(() => [
  { id: 'ada', name: 'Ada', color: 'var(--s-coral)', at: ada(), down: false },
  { id: 'lin', name: 'Lin', color: 'var(--s-blue)', at: lin(), down: is('take', 'carry') },
  { id: 'sam', name: 'Sam', color: 'var(--s-mint)', at: sam(), down: is('press') },
])
// The chosen one is larger and whole, the two others are in the background.
function cursor({ box: [, , w, h], zoom }: Screen, p: (typeof people.value)[number]) {
  const acting = p.id === who.value
  const scale = zoom * (acting ? (p.down ? 1.05 : 1.25) : 1)
  return { ...at(p.at[0] * w, p.at[1] * h, undefined, undefined, { scale }), opacity: acting ? 1 : 0.4, zIndex: acting ? 41 : 40 }
}
</script>
