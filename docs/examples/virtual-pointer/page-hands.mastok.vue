<script setup lang="ts">
import { onBeforeUnmount, useTemplateRef } from 'vue'
import type { HandSource } from 'gesture-os/hands'
declare const camera: HandSource                 // createCameraSource(…), see the hands guide
declare function pick(x: number, y: number): unknown
declare function open(target: unknown): void
// ---8<---
import { createAirPointer, createGestures, createVirtualPointer } from 'gesture-os'
import { createHands } from 'gesture-os/hands'
import { MHandsAim } from 'mastok/hands'

const scene = useTemplateRef('scene')
const gestures = createGestures()                // the scene's
gestures.on('tap', (e) => { open(e.target); return true })

const air = createAirPointer({
  slop: 8,
  through: (el) => el === scene.value,
  fallback: createVirtualPointer(gestures, { targetAt: pick }),
})
const hands = createHands({ pointer: air })
hands.use('finder')
const detach = hands.attach(camera)
onBeforeUnmount(() => { detach(); hands.destroy(); air.destroy() })
</script>

<template>
  <canvas ref="scene" />
  <button type="button">A button of the page</button>
  <!-- with an air pointer the ring names what is under it and turns primary over a control -->
  <MHandsAim :hands="hands" :source="camera" :pointer="air" />
</template>
