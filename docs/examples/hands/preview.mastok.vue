<script setup lang="ts">
import type { Hands, HandSource } from 'gesture-os/hands'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat } from 'mastok'
import { MHandsPreview } from 'mastok/hands'

const { hands, camera } = defineProps<{ hands: Hands; camera: HandSource }>()
providePanels()
// ---8<---
</script>

<template>
  <div style="position: relative; height: 480px">
    <MFloat id="preview" title="Camera">
      <MHandsPreview :source="camera" :hands="hands" mode="Wall" />  <!-- pass `image` to draw a picture behind -->
    </MFloat>
  </div>
</template>
