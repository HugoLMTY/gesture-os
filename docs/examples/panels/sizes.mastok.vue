<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat } from 'mastok'

providePanels()
const inspector = useTemplateRef<InstanceType<typeof MFloat>>('inspector')
</script>

<template>
  <div style="position: relative; height: 480px">
    <!-- `scrollable`: the grip sets the height too. `min-width` is 'content' unless you say otherwise -->
    <MFloat ref="inspector" id="inspector" title="Inspector" side="r" :width="320" scrollable>
      <button :disabled="!inspector?.state.canGrow.right" @click="inspector?.panel.grow(40)">Wider</button>
    </MFloat>
  </div>
</template>
