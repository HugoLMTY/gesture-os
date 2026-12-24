<!-- The pair of the lab drawn flat, with the outline of its lenses in 3D (three/glasses.ts): what the phone sees. -->
<template>
  <svg viewBox="-3.1 -1.15 6.2 2.3">
    <g v-for="side in [1, -1]" :key="side">
      <path :d="ring(side, 0.03)" fill="#2c5a7d" stroke="none" />
      <path :d="ring(side, 0.08)" stroke="#12151c" stroke-width="0.26" />
      <path :d="`M${side * 2.55} -0.55L${side * 3} -0.62L${side * 3.02} -0.1`" stroke="#12151c" stroke-width="0.17" />
    </g>
    <path d="M-0.45 -0.26Q0 -0.55 0.45 -0.26" stroke="#12151c" stroke-width="0.2" />
    <!-- The points that hold on to the frame. -->
    <circle v-for="(p, i) in POINTS" :key="i" class="dot" :cx="p[0]" :cy="p[1]" r="0.075" :style="{ opacity: i < (dots ?? 0) ? 1 : 0, transitionDelay: `${(i % 10) * 60}ms` }" />
  </svg>
</template>

<script setup lang="ts">
defineProps<{ dots?: number }>()
const soft = (v: number) => Math.sign(v) * Math.abs(v) ** 0.72
/** The same rounded square as the rim in 3D; here y goes down. */
function point(side: number, grow: number, a: number): [number, number] {
  const y = soft(Math.sin(a)) * (0.78 + grow)
  const x = soft(Math.cos(a)) * (1.04 + grow) * (1 + 0.09 * y)
  return [side * (1.4 + x), -(y + 0.05 * x)]
}
const ring = (side: number, grow: number) => 'M' + Array.from({ length: 48 }, (_, i) => point(side, grow, (i / 48) * Math.PI * 2).join(' ')).join('L') + 'Z'
// Ten on each side, taken in turn from left and right.
const POINTS = Array.from({ length: 20 }, (_, i) => point(i % 2 ? 1 : -1, 0.08, ((Math.floor(i / 2) * 3) % 10) * (Math.PI / 5) + 0.3))
</script>
