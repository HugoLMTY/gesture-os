<script setup lang="ts">
import type { RelayTransport } from 'gesture-os/transport'
import { MBridgePanel, MBridgeRequests } from 'mastok/handoff'
// ---8<---
const props = defineProps<{ transport: RelayTransport }>()
const linkBase = location.href.split('#')[0]
</script>

<template>
  <!-- show a code, type one, or pick a screen nearby -->
  <MBridgePanel :bridge="props.transport.bridge" :link-base="linkBase" />
  <!-- the question asked to the side that showed the code -->
  <MBridgeRequests :bridge="props.transport.bridge" />
</template>
