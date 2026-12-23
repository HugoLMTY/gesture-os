<!-- The chart Paco carries, drawn once for the laptop, the way up and the wall. -->
<template>
  <svg class="d-ev-chart" viewBox="0 0 120 100" preserveAspectRatio="none">
    <path class="d-ev-chart__axis" d="M8 92h104" />
    <path v-for="(h, k) in [24, 36, 32, 52, 70]" :key="k" :class="['d-ev-chart__bar', { last: k === 4 }]" :d="`M${14 + k * 20} 90v${-h}h13v${h}z`" />
    <path class="d-ev-chart__trend" d="M20 58L40 45 60 50 80 29 100 10" />
  </svg>
</template>
