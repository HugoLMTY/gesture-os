<script setup lang="ts">
import { watchEdgeEntries, type Handoff, type HandoffSpatial } from 'gesture-os/handoff'
import { MHandoffSpatial } from 'mastok/handoff'
// ---8<---
defineProps<{ handoff: Handoff; spatial: HandoffSpatial }>()
</script>

<template>
  <!-- `entries` wires the arriving drag; the question card is part of the component -->
  <MHandoffSpatial :handoff="handoff" :spatial="spatial" :entries="watchEdgeEntries">
    <slot />
  </MHandoffSpatial>
</template>
