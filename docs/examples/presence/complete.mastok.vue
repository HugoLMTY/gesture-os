<script setup lang="ts">
import { onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import { attachCanvas, createCursorChat, createPings, createPlaces, createPresence, createShared, relayTransport } from 'gesture-os/presence'
import { MPresence, MPresenceAvatars } from 'mastok/presence'
// ---8<---
const transport = relayTransport('/api/gos', { name: localStorage.screenName ?? 'Screen' })
const presence = createPresence({ transport, session: 'project-42' })
const places = createPlaces({ presence })
const canvas = places.canvas('board')
const chat = createCursorChat({ presence })
const pings = createPings({ presence })
const shared = createShared({ presence, name: 'project-42:notes' })

const notes = shallowRef<[string, unknown][]>([])
shared.on('change', () => { notes.value = [...shared.entries('note/')] })
const saved = localStorage.getItem('project-42:notes')
if (saved) shared.load(JSON.parse(saved))
const save = () => localStorage.setItem('project-42:notes', JSON.stringify(shared.snapshot()))
const add = () => shared.set(`note/${crypto.randomUUID()}`, 'New note')

const board = useTemplateRef('board')
let detach = () => {}
onMounted(() => { if (board.value) detach = attachCanvas(board.value, canvas); addEventListener('pagehide', save) })
onUnmounted(() => {
  save()
  removeEventListener('pagehide', save)
  detach()
  presence.destroy()
  transport.close()
})
</script>

<template>
  <MPresenceAvatars :presence="presence" :canvas="canvas" />
  <button type="button" @click="add">Add a note</button>
  <div ref="board" style="position: relative; height: 480px">
    <p v-for="[key, text] in notes" :key="key">{{ text }}</p>
    <MPresence :presence="presence" :canvas="canvas" :chat="chat" :pings="pings" />
  </div>
</template>
