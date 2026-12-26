<script setup lang="ts">
import { onUnmounted, useTemplateRef } from 'vue'
import { createNotes, type Handoff } from 'gesture-os/handoff'
import { MHandoff, MHandoffBar } from 'mastok/handoff'
import { MNotes, notePreview, notesLocalStore } from 'mastok/notes'
// ---8<---
const props = defineProps<{ handoff: Handoff }>()

const store = notesLocalStore()
const notes = createNotes({ handoff: props.handoff, name: 'Desk', store, preview: (note) => notePreview(note) })
void store.adopt(notes)                                        // takes back the notes of closed tabs
onUnmounted(() => notes.destroy())

const layer = useTemplateRef<InstanceType<typeof MNotes>>('layer')
</script>

<template>
  <MHandoff :handoff="handoff" :band="false">
    <MNotes ref="layer" :notes="notes" :handoff="handoff" />
    <!-- a "new note" button next to the handoff handle -->
    <MHandoffBar :handoff="handoff" :notes="notes" expand="right" @note="(n) => layer?.focus(n.id)" />
  </MHandoff>
</template>
