<script setup lang="ts">
import { createGestures, createVirtualPointer } from 'gesture-os'
import { createCameraSource, createHands, createMediaPipeDetector } from 'gesture-os/hands'
import { MHandsAim } from 'mastok/hands'

const pointer = createVirtualPointer(createGestures())
const hands = createHands({ pointer })
hands.use('finder')
const camera = createCameraSource({ detector: createMediaPipeDetector() })
hands.attach(camera)
void camera.start()
// ---8<---
</script>

<template>
  <!-- the ring at the finder's place; a click sends a ring out of it -->
  <MHandsAim :hands="hands" :source="camera" :pointer="pointer" />
</template>
