<script setup lang="ts">
import { onBeforeUnmount } from 'vue'
import { createCameraSource, createHands, createMediaPipeDetector } from 'gesture-os/hands'
import { MHandsHud } from 'mastok/hands'

const hands = createHands()
hands.use('wall')
const camera = createCameraSource({ detector: createMediaPipeDetector() })
hands.attach(camera)
onBeforeUnmount(() => { camera.stop(); hands.destroy() })
// ---8<---
</script>

<template>
  <div style="position: relative; height: 480px">
    <button @click="camera.start()">Start the camera</button>
    <MHandsHud :hands="hands" :source="camera" />  <!-- marks, hold rings, the camera's state -->
  </div>
</template>
