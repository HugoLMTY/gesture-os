<!-- A small drawing of a window, for the scenes. -->
<template>
  <div class="s-o s-win" :class="{ 's-win--hot': hot }">
    <div class="s-win__bar">
      <i v-if="tint" class="s-win__tint" :style="{ background: tint }" />
      <b>{{ title }}</b>
      <svg viewBox="0 0 44 12" class="s-win__tools"><path d="M3 4l4 4 4-4M19 3.5h7v6h-7zM35 3l6 6M41 3l-6 6" /></svg>
    </div>
    <div class="s-win__body"><slot /></div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string; hot?: boolean; tint?: string }>()
</script>
