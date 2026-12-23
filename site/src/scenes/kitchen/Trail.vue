<!-- What a sweep leaves behind the hand. -->
<template>
  <svg class="s-o d-am-trail d-z4" viewBox="0 0 90 80" :style="at(x, y, 90, 80, { show })">
    <path d="M8 16h60M20 40h66M10 64h50" />
  </svg>
</template>

<script setup lang="ts">
import { at } from '../../stage/beats'

defineProps<{ x: number; y: number; show: boolean }>()
</script>
