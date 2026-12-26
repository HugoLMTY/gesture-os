<script setup lang="ts">
import type { Handoff } from 'gesture-os/handoff'
import { MHandoff } from 'mastok/handoff'
// ---8<---
// `handoff` is the one of the minimal example, with its view registered
defineProps<{ handoff: Handoff }>()
</script>

<template>
  <!-- a chip for each screen, and a notice for what was sent, received or failed -->
  <MHandoff :handoff="handoff">
    <slot />
  </MHandoff>
</template>
