<script setup lang="ts">
import { createAirPointer } from 'gesture-os'
import { createCameraSource, createHands, createMediaPipeDetector } from 'gesture-os/hands'
import { MHandsAim } from 'mastok/hands'

const pointer = createAirPointer({ slop: 8 })
const hands = createHands({ pointer })
hands.use('finder')
const camera = createCameraSource({ detector: createMediaPipeDetector() })
hands.attach(camera)
void camera.start()
// ---8<---
</script>

<template>
  <!-- with an air pointer the ring also names and colours the control it is over -->
  <MHandsAim :hands="hands" :source="camera" :pointer="pointer" />
</template>
