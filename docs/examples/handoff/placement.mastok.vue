<script setup lang="ts">
import { snap, type HandoffSpatial } from 'gesture-os/handoff'
import { MHandoffPlacement } from 'mastok/handoff'
// ---8<---
defineProps<{ spatial: HandoffSpatial }>()
</script>

<template>
  <MHandoffPlacement :spatial="spatial" :snap="snap" />
</template>
