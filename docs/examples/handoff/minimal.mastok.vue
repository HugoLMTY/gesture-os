<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef } from 'vue'
import { MHandoff, MHandoffBar } from 'mastok/handoff'
import { createHandoff, broadcastTransport } from 'gesture-os/handoff'

const transport = broadcastTransport({ name: 'Studio tab' })
const handoff = createHandoff({ transport })

const text = ref('Write here, then send this tab')
const view = useTemplateRef<HTMLElement>('view')

onMounted(() => handoff.register(view.value!, {
  kind: 'doc',
  serialize: () => text.value,
  hydrate: (state) => { text.value = String(state) },
  close: () => { text.value = '' },
}))
onUnmounted(() => {
  handoff.destroy()
  transport.close()
})
</script>

<template>
  <MHandoff :handoff="handoff" :band="false">
    <textarea ref="view" v-model="text" />
    <MHandoffBar expand="right" />
  </MHandoff>
</template>
