<!-- One canvas, three people: Ada with a mouse, Lin with a finger on a tablet, Sam with a hand in the air. Sam joins,
     Ada drags a window, Lin leaves a word at the cursor, Sam follows Ada's view, and it all comes back. -->
<template>
  <div class="s-o d-bt-canvas d-z1" :style="at(8, 8, 344, 194)">
    <div class="s-o d-bt-grid" :style="at(pan[0], pan[1])" />
  </div>
  <i class="s-o d-bt-frame d-z1" :style="at(8, 8, 344, 194, { show: following })" />
  <div class="s-o d-bt-follow d-z1" :style="at(16, following ? 16 : 8, undefined, undefined, { show: following })">
    <i />{{ fr ? 'Sam suit Ada' : 'Sam follows Ada' }}
  </div>

  <div v-for="p in pile" :key="p.id" class="s-o d-bt-who d-z1" :style="at(p.x, 16, 20, 20, { show: p.show, scale: p.show ? 1 : 0.4 })">
    <b :class="{ on: p.on }" :style="{ '--c': p.color }">{{ p.id }}</b>
  </div>
  <div class="s-o d-bt-live d-z1" :style="at(joined ? 272 : 286, 22, 8, 8)"><i /></div>

  <div v-for="(n, k) in NOTES" :key="k" class="s-o d-bt-note d-z2" :style="at(n.x + pan[0], n.y + pan[1], 60, 40, { turn: n.turn })">
    <div :class="{ tapped: k === 1 && tapped }" :style="{ '--c': n.color }"><i class="s-ln" /><i class="s-ln" /></div>
  </div>

  <div class="s-o d-bt-win d-z3" :class="{ held, 'd-bt-win--grab': is('bt:grab') }" :style="at(win[0] + pan[0], win[1] + pan[1], 100, 66, { turn: held ? 3 : 0, scale: held ? 1.05 : 1 })">
    <div class="d-bt-win__box" :class="{ landed: is('bt:drop', 'bt:follow') }">
      <header><i /><i /><i /></header>
      <span class="s-ln" style="width: 70%" />
      <span class="s-ln" style="width: 45%" />
      <p><em /><em /><em /></p>
    </div>
  </div>

  <i v-for="w in waves" :key="w.id" class="s-o d-bt-wave d-z3" :class="{ on: w.on }" :style="[at(w.x + pan[0], w.y + pan[1], 0, 0), { '--c': w.color }]"><b /><b /></i>

  <div class="s-o d-bt-say d-z4" :style="at(80 + pan[0], 124 + pan[1], undefined, undefined, { show: said, scale: said ? 1 : 0.7 })">{{ fr ? 'ici ?' : 'here?' }}</div>

  <div class="s-o d-bt-cur d-z3" :class="{ down: held }" :style="at(ada[0] + pan[0], ada[1] + pan[1])">
    <div class="d-bt-drift d-bt-drift--a" style="--c: var(--s-coral)">
      <i class="d-bt-press" />
      <svg viewBox="0 0 20 22"><path d="M2 2l15 7.5-6.6 1.8L7 18z" /></svg>
      <span><Mouse />Ada</span>
    </div>
  </div>
  <div class="s-o d-bt-cur d-z4" :class="{ down: is('bt:drag') }" :style="at(lin[0] + pan[0], lin[1] + pan[1])">
    <div class="d-bt-drift d-bt-drift--l" style="--c: var(--s-blue)">
      <i class="d-bt-finger" />
      <span><Tablet />Lin</span>
    </div>
  </div>
  <div class="s-o d-bt-cur d-z4" :style="at(sam[0] + pan[0], sam[1] + pan[1], undefined, undefined, { show: joined, scale: joined ? 1 : 0.4 })">
    <div class="d-bt-drift d-bt-drift--s" style="--c: var(--s-mint)">
      <i class="d-bt-air"><b /><i /></i>
      <span><Hand />Sam</span>
    </div>
  </div>
</template>

<script lang="ts">
/** The beats of the scene, and the one shown when nothing may move. The card sets how long a beat lasts (stage/Mini.vue). */
export const score = {
  beats: ['bt:join', 'bt:grab', 'bt:drag', 'bt:carry', 'bt:drop', 'bt:follow', 'bt:right', 'bt:left', 'bt:back'],
  rest: 'bt:carry',
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { Hand, Mouse, Tablet } from '@lucide/vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'

const { is, span, fr } = useScene()

type Point = [number, number]
const pick = (map: Record<string, Point>, other: Point): Point => Object.entries(map).find(([b]) => is(b))?.[1] ?? other

const joined = computed(() => !is('bt:back'))
const held = computed(() => span('bt:grab', 'bt:carry'))
const following = computed(() => span('bt:follow', 'bt:left'))
const tapped = computed(() => span('bt:drag', 'bt:left'))
const said = computed(() => span('bt:carry', 'bt:left'))

// Sam's view follows Ada: what is on the canvas slides against Ada's move.
const pan = computed(() => pick({ 'bt:right': [-16, 2], 'bt:left': [14, -8] }, [0, 0]))

const START: Point = [104, 56]
const win = computed(() => pick({ 'bt:join': START, 'bt:grab': START, 'bt:drag': [148, 50], 'bt:carry': [182, 66], 'bt:back': START }, [206, 74]))
const ada = computed(() =>
  pick(
    {
      'bt:join': [126, 90],
      'bt:grab': [142, 62],
      'bt:drag': [186, 56],
      'bt:carry': [220, 72],
      'bt:drop': [248, 80],
      'bt:follow': [262, 120],
      'bt:right': [300, 96],
      'bt:left': [132, 120],
    },
    [96, 124],
  ),
)
const lin = computed(() =>
  pick({ 'bt:join': [112, 166], 'bt:grab': [92, 156], 'bt:drag': [70, 148], 'bt:carry': [72, 150], 'bt:drop': [78, 154], 'bt:follow': [90, 160], 'bt:right': [96, 150], 'bt:left': [72, 158] }, [126, 170]),
)
const sam = computed(() =>
  pick({ 'bt:join': [190, 156], 'bt:grab': [172, 146], 'bt:drag': [158, 160], 'bt:carry': [170, 150], 'bt:drop': [192, 162], 'bt:follow': [188, 166], 'bt:right': [204, 166], 'bt:left': [178, 164] }, [190, 190]),
)

const NOTES = [
  { x: 32, y: 50, turn: -3, color: 'var(--s-violet)' },
  { x: 34, y: 128, turn: 2, color: 'var(--primary)' },
  { x: 264, y: 148, turn: -2, color: 'var(--s-mint)' },
]

// The avatars make room for Sam.
const pile = computed(() => [
  { id: 'A', color: 'var(--s-coral)', x: joined.value ? 286 : 300, show: true, on: span('bt:grab', 'bt:left') && !is('bt:follow') },
  { id: 'L', color: 'var(--s-blue)', x: joined.value ? 300 : 314, show: true, on: span('bt:drag', 'bt:carry') },
  { id: 'S', color: 'var(--s-mint)', x: joined.value ? 314 : 336, show: joined.value, on: is('bt:join') || following.value },
])

// Rings where something happens: Sam arriving, Ada's press and release, Lin's tap, the start of the follow.
const waves = computed(() => [
  { id: 'sam', x: 190, y: 156, color: 'var(--s-mint)', on: is('bt:join', 'bt:grab') },
  { id: 'grab', x: 142, y: 62, color: 'var(--s-coral)', on: is('bt:grab', 'bt:drag') },
  { id: 'tap', x: 70, y: 148, color: 'var(--s-blue)', on: is('bt:drag', 'bt:carry') },
  { id: 'drop', x: 248, y: 80, color: 'var(--s-coral)', on: is('bt:drop', 'bt:follow') },
  { id: 'eye', x: 262, y: 120, color: 'var(--s-coral)', on: is('bt:follow', 'bt:right') },
])
</script>
