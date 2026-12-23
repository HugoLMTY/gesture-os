<!-- The camera on top of a screen: what reads the hand. Its lens fills while it follows one. -->
<template>
  <svg class="s-o d-am-cam d-z1 d-scenery" viewBox="0 0 64 28" :style="at(x, y, 64, 28)">
    <rect x="2" y="2" width="60" height="22" rx="11" />
    <circle :class="{ on }" cx="32" cy="13" r="6" />
  </svg>
</template>

<script setup lang="ts">
import { at } from '../../stage/beats'

defineProps<{ x: number; y: number; on: boolean }>()
</script>
