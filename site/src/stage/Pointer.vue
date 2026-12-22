<!-- The pointer of the scenes: an arrow, or a fingertip. -->
<template>
  <div class="s-o s-pointer" :class="{ 's-pointer--down': down }" :style="at(x, y, undefined, undefined, { show })">
    <i v-if="touch" class="s-pointer__touch" />
    <template v-else>
      <svg viewBox="0 0 20 22" :style="{ color }"><path d="M2 2l15 7.5-6.6 1.8L7 18z" /></svg>
      <span v-if="name" class="s-pointer__name" :style="{ background: color }">{{ name }}</span>
    </template>
  </div>
</template>

<script setup lang="ts">
import { at } from './beats'

withDefaults(defineProps<{ x: number; y: number; down?: boolean; show?: boolean; touch?: boolean; name?: string; color?: string }>(), {
  show: true,
  color: 'var(--foreground)',
})
</script>
