<script setup lang="ts">
import { useTemplateRef } from 'vue'
import type { Handoff, HandoffSpatial } from 'gesture-os/handoff'
import { MHandoff, MHandoffBar, MHandoffSpatial } from 'mastok/handoff'
// ---8<---
// `spatial` is created as in the plain example, with `size` returning the size of the screen area below
defineProps<{ handoff: Handoff; spatial: HandoffSpatial }>()

const screen = useTemplateRef<InstanceType<typeof MHandoffSpatial>>('screen')
const host = () => screen.value?.host ?? null
</script>

<template>
  <MHandoff :handoff="handoff" :band="false">
    <!-- the edge light, the card coming in from a neighbour and the landing -->
    <MHandoffSpatial ref="screen" :handoff="handoff" :spatial="spatial">
      <slot />
      <!-- its handle is dragged to an edge -->
      <MHandoffBar :handoff="handoff" :spatial="spatial" :host="host" expand="right" />
    </MHandoffSpatial>
  </MHandoff>
</template>
