<script setup lang="ts">
import { onBeforeUnmount } from 'vue'
import type { Gestures } from 'gesture-os'
import type { HandSource } from 'gesture-os/hands'
declare const gestures: Gestures
declare const camera: HandSource                 // createCameraSource(…), see the hands guide
declare function objectAt(x: number, y: number): unknown
// ---8<---
import { createVirtualPointer } from 'gesture-os'
import { createHands } from 'gesture-os/hands'
import { MHandsAim } from 'mastok/hands'

const pointer = createVirtualPointer(gestures, { targetAt: objectAt })
const hands = createHands({ pointer })
hands.use('finder')
const detach = hands.attach(camera)
onBeforeUnmount(() => { detach(); hands.destroy() })
</script>

<template>
  <!-- the viewfinder: a ring where the hand points, and a pulse at each press -->
  <MHandsAim :hands="hands" :source="camera" :pointer="pointer" />
</template>
