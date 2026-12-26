<script setup lang="ts">
import type { RelayTransport } from 'gesture-os/transport'
import { MBridgeMark, MBridgePanel, MBridgeRequests } from 'mastok/handoff'
// ---8<---
const props = defineProps<{ link: RelayTransport }>()
const linkBase = location.href.split('#')[0]
</script>

<template>
  <!-- get a code, type one, or pick a screen nearby -->
  <MBridgePanel :bridge="props.link.bridge" :link-base="linkBase" />
  <!-- the question asked on the screen that showed the code -->
  <MBridgeRequests :bridge="props.link.bridge" />
  <!-- stays while a bridge is open, and closes it -->
  <MBridgeMark :bridge="props.link.bridge" />
</template>
