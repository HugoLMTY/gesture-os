<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { createAirPointer, createCommands } from 'gesture-os'
import { bindHands, createCameraSource, createHands, createMediaPipeDetector, resolveHandsConfig } from 'gesture-os/hands'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat } from 'mastok'
import { MHandsAim, MHandsChip, MHandsHud, MHandsPreview } from 'mastok/hands'

providePanels()
const STORE = 'app.hands.v1'
const saved = (): unknown => {
  try { return JSON.parse(localStorage.getItem(STORE) ?? '{}') } catch { return {} }
}
const config = resolveHandsConfig(saved())
const pointer = createAirPointer({ slop: 8 })
const hands = createHands({ config, pointer })
hands.use('wall')
hands.use('finder')

const page = ref(0)
const notice = ref<{ text: string; icon?: string; at: number } | null>(null)
const say = (text: string, icon: string): void => { notice.value = { text, icon, at: Date.now() } }
hands.on('hand:flick', (e) => { page.value += e.detail.page === 'next' ? 1 : -1; return true })
const os = createCommands({ bindings: { lights: ['hand:thumbupHold', 'key:L'] } })
os.command('lights', () => { say('Lights', 'lightbulb'); return true })
const unbind = bindHands(hands, os)

const camera = createCameraSource({ detector: createMediaPipeDetector({ settings: config.mediapipe }), maxFps: 15 })
const detach = hands.attach(camera)
const enabled = ref(false)
const dominant = (side: string): void => { localStorage.setItem(STORE, JSON.stringify({ hands: { dominant: side } })) }
onBeforeUnmount(() => { camera.stop(); detach(); unbind(); hands.destroy() })
// ---8<---
</script>

<template>
  <div style="position: relative; height: 480px">
    <MHandsChip v-model:enabled="enabled" :source="camera" :hands="hands" manage dominant @update:dominant="dominant" />
    <p>Page {{ page }}</p>
    <MFloat id="preview" title="Camera"><MHandsPreview :source="camera" :hands="hands" /></MFloat>
    <MHandsHud :hands="hands" :source="camera" :enabled="enabled" :show-source="false" :notice="notice" />
    <MHandsAim :hands="hands" :source="camera" :pointer="pointer" />
  </div>
</template>
