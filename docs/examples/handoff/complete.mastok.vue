<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef } from 'vue'
import {
  attachCursorCrossing, createCursorCrossing, createHandoff, createHandoffSpatial, createNotes,
  relayTransport, snap, trackWindowPlacement, watchEdgeEntries, type Arrangement,
} from 'gesture-os/handoff'
import { createCommands, attachKeys } from 'gesture-os'
import {
  MBridgeDialog, MBridgeRequests, MCrossing, MHandoff, MHandoffBar, MHandoffPlacement, MHandoffSpatial,
} from 'mastok/handoff'
import { MNotes, notePreview, notesLocalStore } from 'mastok/notes'

const keep = (storage: Storage, key: string) => {
  const value = storage.getItem(key) ?? crypto.randomUUID()
  storage.setItem(key, value)
  return value
}
const screen = useTemplateRef<InstanceType<typeof MHandoffSpatial>>('screen')
const layer = useTemplateRef<InstanceType<typeof MNotes>>('layer')
const view = useTemplateRef<HTMLElement>('view')
const host = () => screen.value?.host ?? null
const size = () => ({ width: host()?.clientWidth ?? innerWidth, height: host()?.clientHeight ?? innerHeight })

const text = ref(localStorage.getItem('text') ?? '')
const bridging = ref(false)
const placing = ref(false)

const transport = relayTransport('/api/gos', { name: document.title })
const os = createCommands({ bindings: { 'handoff.throwRight': ['key:Mod+Alt+ArrowRight'] } })
const keys = attachKeys(window, os)
const handoff = createHandoff({
  transport, os, size, timeoutMs: 30_000,
  accept: (offer) => offer.peer.kind === 'own' || confirm(`Take the ${offer.kind} from ${offer.peer.name}?`),
})
const spatial = createHandoffSpatial({
  handoff, transport, os, size,
  device: keep(sessionStorage, 'device'),
  desktop: keep(localStorage, 'desktop'),
  neighbours: { reach: 'direction' },
  store: {
    load: () => JSON.parse(localStorage.getItem('screens') ?? 'null') as Arrangement | null,
    save: (plan) => localStorage.setItem('screens', JSON.stringify(plan)),
  },
})
const stopWindows = trackWindowPlacement(spatial)
const store = notesLocalStore()
const notes = createNotes({ handoff, name: document.title, store, preview: (note) => notePreview(note) })
void store.adopt(notes)
const crossing = createCursorCrossing({ transport, spatial, size: () => ({ width: innerWidth, height: innerHeight }) })
const binding = attachCursorCrossing(crossing)

const saveText = () => localStorage.setItem('text', text.value)

onMounted(() => handoff.register(view.value!, {
  kind: 'doc',
  serialize: () => text.value,
  hydrate: (content) => { text.value = String(content); saveText() },
  close: () => { text.value = ''; localStorage.removeItem('text') },
}))
onUnmounted(() => {
  binding.destroy()
  crossing.destroy()
  notes.destroy()
  stopWindows()
  spatial.destroy()
  handoff.destroy()
  keys()
  os.destroy()
  transport.close()
})
</script>

<template>
  <button @click="bridging = true">Connect another account</button>
  <button @click="placing = !placing">Place the screens</button>
  <MHandoffPlacement v-if="placing" :spatial="spatial" :snap="snap" />

  <MHandoff :handoff="handoff" :band="false">
    <MHandoffSpatial ref="screen" :handoff="handoff" :spatial="spatial" :entries="watchEdgeEntries">
      <textarea ref="view" v-model="text" @change="saveText" />
      <MNotes ref="layer" :notes="notes" :handoff="handoff" />
      <MHandoffBar
        :handoff="handoff" :spatial="spatial" :host="host" :notes="notes" expand="right"
        @note="(n) => layer?.focus(n.id)"
      />
    </MHandoffSpatial>
  </MHandoff>

  <MBridgeDialog v-model="bridging" :bridge="transport.bridge" />
  <MBridgeRequests :bridge="transport.bridge" />
  <MCrossing :crossing="crossing" />
</template>
