<script setup lang="ts">
import { useTemplateRef } from 'vue'
import type { AppContext } from 'gesture-os/apps'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat } from 'mastok'

const props = defineProps<{ ctx: AppContext }>()
providePanels({ place: props.ctx.place })
const inspector = useTemplateRef<InstanceType<typeof MFloat>>('inspector')
</script>

<template>
  <button v-if="inspector?.state.out" @click="inspector.panel.home()">Put it back</button>
  <div style="position: relative; height: 480px">
    <!-- out of its window, it is teleported into the page's element -->
    <MFloat ref="inspector" id="inspector" title="Inspector" :width="220" place="page">…</MFloat>
  </div>
</template>
