<script setup lang="ts">
import { ref } from 'vue'
import type { Hands, HandSource } from 'gesture-os/hands'
import { MHandsHud, provideMHandsTexts } from 'mastok/hands'

const { hands, camera } = defineProps<{ hands: Hands; camera: HandSource }>()
const notice = ref<{ text: string; icon?: string; at: number } | null>(null)
hands.on('hand:thumbupHold', () => { notice.value = { text: 'Lights on', icon: 'lightbulb', at: Date.now() }; return true })
provideMHandsTexts({ hudCameraOn: 'Camera on' })
// ---8<---
</script>

<template>
  <!-- `unit` scales it for a screen read from far; `holds-off` hides the rings where a fist is a game -->
  <MHandsHud :hands="hands" :source="camera" :unit="28" :notice="notice" :holds-off="false" />
</template>
