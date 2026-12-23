<!-- One LED, drawn the same on every screen and on the board: the shared part is what says "the same bench". -->
<template>
  <g class="d-am-led" :class="{ on }">
    <path class="d-am-led__legs" d="M-8 10v16M8 10v16" />
    <path class="d-am-led__dome" d="M-16 10V-8a16 16 0 0 1 32 0v18z" />
    <path class="d-am-led__rim" d="M-20 10h40" />
    <path class="d-am-led__rays" d="M0-33v-11M-21-27l-8-8M21-27l8-8M-27-9h-11M27-9h11" />
  </g>
</template>

<script setup lang="ts">
defineProps<{ on?: boolean }>()
</script>
