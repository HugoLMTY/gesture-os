<!-- A clip as a phone lists it: its picture, a play mark and its length. -->
<template>
  <div class="d-ev-clip">
    <Shot :kind="kind" />
    <span class="d-ev-play"><PlayIcon /></span>
    <span class="d-ev-length">{{ length }}</span>
  </div>
</template>

<script setup lang="ts">
import { Play as PlayIcon } from '@lucide/vue'
import Shot from './Shot.vue'

defineProps<{ kind: 'hill' | 'sea' | 'city'; length: string }>()
</script>
