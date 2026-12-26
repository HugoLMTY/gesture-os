<template>
  <div class="d-tripart">
    <MapArt />
    <div><b>{{ fr ? 'Week-end à la mer' : 'Weekend by the sea' }}</b><i class="s-ln" style="width: 70%" /><i class="s-ln" style="width: 48%" /></div>
  </div>
</template>

<script setup lang="ts">
import MapArt from './MapArt.vue'

defineProps<{ fr: boolean }>()
</script>
