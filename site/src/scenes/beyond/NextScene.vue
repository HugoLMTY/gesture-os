<template>
  <!-- The computer: a wide screen on a foot, with its right edge to go through. -->
  <div class="s-o d-bn-computer d-z1" :style="at(14, 26, 200, 130)">
    <i class="d-bn-neck" />
    <i class="d-bn-foot" />
    <div class="d-bn-screen">
      <div class="d-bn-lines s-idle"><i v-for="(l, i) in deskLines" :key="i" class="s-ln" :style="box(l)" /></div>
    </div>
    <div class="d-bn-edge d-bn-edge--right" :class="edge(['move:2'], ['move:3', 'move:4', 'copy:2', 'copy:3'])"><i /></div>
    <div class="d-bn-wave d-bn-wave--right" :class="{ on: is('move:4', 'move:5', 'copy:3', 'copy:4') }"><i /><i /></div>
  </div>
  <!-- The tablet, held upright. -->
  <div class="s-o d-bn-tablet d-z2" :style="at(250, 30, 94, 150)">
    <div class="d-bn-screen">
      <div class="d-bn-lines s-idle"><i v-for="(l, i) in tabletLines" :key="i" class="s-ln" :style="box(l)" /></div>
    </div>
    <div class="d-bn-edge d-bn-edge--left" :class="edge(['copy'], ['move:3', 'move:4', 'copy:2', 'copy:3'])"><i /></div>
    <div class="d-bn-wave d-bn-wave--left" :class="{ on: is('move:4', 'move:5', 'copy:3', 'copy:4') }"><i /><i /></div>
  </div>

  <!-- The view that travels, and the copy of it. At the first beat they swap with no transition: same drawing, same
       place, so the loop closes without anything flying back. -->
  <div
    v-for="v in views"
    :key="v.key"
    class="s-o d-bn-view d-z3"
    :class="{ 'd-bn-view--jump': is('move'), 'd-bn-view--held': v.held, 'd-bn-view--land': v.land, 'd-bn-view--grab': v.key === 'copy' && is('copy') }"
    :style="v.style"
  >
    <div class="d-bn-body">
      <svg class="d-bn-plan" viewBox="0 0 100 100" preserveAspectRatio="none">
        <path class="d-bn-park" d="M0 58h38v42H0z" />
        <path class="d-bn-water" d="M62 100C58 76 74 62 100 58v42z" />
        <path class="d-bn-road" d="M-4 34C24 34 30 52 52 54S80 30 104 24" />
      </svg>
      <i class="d-bn-spot"><i /></i>
      <div class="d-bn-mini">
        <span><i /><b /></span>
        <b /><b />
      </div>
      <div class="d-bn-switch"><i /><em /></div>
    </div>
    <span v-if="v.key === 'copy'" class="d-bn-plus" :class="{ on: is('copy', 'copy:2', 'copy:3') }"><Plus aria-hidden="true" /></span>
  </div>

  <!-- A ring where the press lands. -->
  <div class="s-o d-bn-tap d-z3" :class="{ on: is('move:2') }" :style="at(108, 98, 0, 0)"><i /></div>
  <div class="s-o d-bn-tap d-z3" :class="{ on: is('copy', 'copy:2'), late: true }" :style="at(301, 114, 0, 0)"><i /></div>

  <!-- The mouse moves the view, a finger leaves the copy. -->
  <div class="s-o d-bn-hold d-z4" :style="at(mouse.x, mouse.y, undefined, undefined, { show: mouse.show })">
    <div class="d-bn-drift"><Pointer :x="0" :y="0" :down="is('move:2', 'move:3', 'move:4')" /></div>
  </div>
  <div class="s-o d-bn-hold d-z4" :style="at(finger.x, finger.y, undefined, undefined, { show: finger.show })">
    <div class="d-bn-drift d-bn-drift--finger"><Pointer touch :x="0" :y="0" :down="is('copy', 'copy:2', 'copy:3')" /></div>
  </div>
</template>

<script lang="ts">
/**
 * `move…`: the mouse drags the view from the computer to the tablet. `copy…`: a finger drags a copy back, both screens
 * have it, then the tablet's fades. The card sets how long a beat lasts (stage/Mini.vue).
 */
export const score = {
  beats: ['move', 'move:2', 'move:3', 'move:4', 'move:5', 'copy', 'copy:2', 'copy:3', 'copy:4', 'copy:5'],
  rest: 'move:4',
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { Plus } from '@lucide/vue'
import Pointer from '../../stage/Pointer.vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'

const { is, span } = useScene()

// Pale content at rest: left, top, width, in percent of the screen.
const deskLines = [
  [6, 7, 30], [80, 7, 14], [80, 24, 15], [80, 34, 11], [80, 44, 14], [80, 54, 9], [6, 24, 8], [6, 34, 6], [6, 44, 8], [6, 86, 42], [54, 86, 20],
]
const tabletLines = [[10, 5, 46], [10, 18, 80], [10, 27, 62], [10, 36, 74], [10, 52, 80], [10, 61, 48], [10, 70, 70], [10, 88, 56], [10, 93, 36]]
const box = ([x, y, w]: number[]) => ({ left: `${x}%`, top: `${y}%`, width: `${w}%` })
const edge = (held: string[], lit: string[]) => ({ held: is(...held), on: is(...lit) })

// Where the view can be.
const desk = () => at(40, 46, 112, 82)
const tab = () => at(259, 48, 76, 108)

const views = computed(() => {
  // The one that was moved: computer, then tablet.
  let style = desk()
  if (is('move:2')) style = at(58, 41, 112, 82, { scale: 1.05, turn: -1.5 })
  else if (is('move:3')) style = at(108, 47, 106, 80, { turn: 5 })
  else if (is('move:4')) style = at(190, 55, 84, 78, { turn: 9, scale: 0.96 })
  else if (is('copy:5')) style = at(259, 48, 76, 108, { show: false, scale: 0.9 })
  else if (span('move:5')) style = tab()

  // The copy: waits unseen over the one on the tablet, then goes to the computer.
  let copy = at(259, 48, 76, 108, { show: false })
  if (is('copy')) copy = at(255, 44, 76, 108, { scale: 1.04, turn: -2 })
  else if (is('copy:2')) copy = at(232, 50, 80, 98, { turn: -5 })
  else if (is('copy:3')) copy = at(176, 56, 90, 80, { turn: -9, scale: 0.96 })
  else if (span('copy:4')) copy = desk()

  return [
    { key: 'view', style, held: span('move:2', 'move:4'), land: is('move:5', 'copy') },
    { key: 'copy', style: copy, held: span('copy', 'copy:3'), land: span('copy:4') },
  ]
})

const mouse = computed(() => {
  if (is('move')) return { x: 106, y: 100, show: true }
  if (is('move:2')) return { x: 124, y: 95, show: true }
  if (is('move:3')) return { x: 172, y: 98, show: true }
  if (is('move:4')) return { x: 238, y: 102, show: true }
  if (is('move:5')) return { x: 304, y: 134, show: true }
  if (is('copy:5')) return { x: 150, y: 142, show: true }
  return { x: 232, y: 182, show: false }
})
const finger = computed(() => {
  if (is('move:5')) return { x: 320, y: 184, show: true }
  if (is('copy')) return { x: 301, y: 114, show: true }
  if (is('copy:2')) return { x: 270, y: 112, show: true }
  if (is('copy:3')) return { x: 219, y: 106, show: true }
  if (is('copy:4')) return { x: 126, y: 118, show: true }
  return { x: is('copy:5') ? 140 : 332, y: is('copy:5') ? 176 : 204, show: false }
})
</script>
