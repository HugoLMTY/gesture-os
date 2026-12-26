<script setup lang="ts">
import { ref } from 'vue'
import { createCameraSource, createHands, createMediaPipeDetector } from 'gesture-os/hands'
import { MHandsChip } from 'mastok/hands'

const hands = createHands()
const camera = createCameraSource({ detector: createMediaPipeDetector() })
hands.attach(camera)
const enabled = ref(false)
// ---8<---
</script>

<template>
  <!-- `manage`: a click starts and stops the source; its errors unfold under the pill -->
  <MHandsChip v-model:enabled="enabled" :source="camera" :hands="hands" manage dominant />
</template>
