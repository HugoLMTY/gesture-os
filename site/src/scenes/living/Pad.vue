<!-- A gamepad large enough to show what is pushed: the arm of the cross that goes, the button that is pressed. Same
     outline as the sofa's (LivingScene). -->
<template>
  <div class="s-o d-nt-pad d-z4" :style="at(x, y, w, (w * 2) / 3)">
    <svg viewBox="0 0 120 80" :class="{ dip: press }">
      <path class="d-nt-pad__body" :style="color ? { fill: color } : undefined" d="M34 14h52a26 26 0 0 1 26 23l4 24a13 13 0 0 1-23 9L80 56H40L27 70a13 13 0 0 1-23-9l4-24a26 26 0 0 1 26-23z" />
      <circle class="d-nt-pad__well" cx="33" cy="35" r="18" />
      <circle class="d-nt-pad__well" cx="87" cy="35" r="18" />
      <rect class="d-nt-pad__key" x="29" y="31" width="8" height="8" />
      <rect v-for="(a, name) in ARMS" :key="name" class="d-nt-pad__key" :class="{ on: dir === name }" :x="a[0]" :y="a[1]" :width="a[2]" :height="a[3]" rx="1.5" />
      <circle v-for="(b, name) in BUTTONS" :key="name" class="d-nt-pad__key" :class="{ on: press === name }" :cx="b[0]" :cy="b[1]" r="5" />
      <!-- What was just pushed rings: the arm alone is too small to catch the eye. -->
      <circle v-if="dir" :key="dir" class="d-nt-pad__ripple d-nt-pad__ripple--dir" :cx="TIPS[dir][0]" :cy="TIPS[dir][1]" r="6" />
      <circle v-if="press" :key="press" class="d-nt-pad__ripple" :style="{ stroke: color ?? 'var(--primary)' }" :cx="BUTTONS[press][0]" :cy="BUTTONS[press][1]" r="8" />
    </svg>
  </div>
</template>

<script setup lang="ts">
import { at } from '../../stage/beats'

defineProps<{ x: number; y: number; w: number; color?: string; dir?: 'up' | 'down' | 'left' | 'right'; press?: 'a' | 'b' }>()
// x, y, width, height of each arm; then the centre of each button (`a` below, `b` on the right).
const ARMS = { up: [29, 21, 8, 11], down: [29, 38, 8, 11], left: [19, 31, 11, 8], right: [36, 31, 11, 8] }
const TIPS = { up: [33, 23], down: [33, 47], left: [21, 35], right: [45, 35] }
const BUTTONS = { a: [87, 45], b: [97, 35], x: [77, 35], y: [87, 25] } as const
</script>
