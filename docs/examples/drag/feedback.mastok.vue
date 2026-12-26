<script setup lang="ts">
import { ref } from 'vue'
declare function move(id: string, into: string): void
// ---8<---
import { MDrag, vDragSource, vDropTarget, type MDragEvent } from 'mastok/drag'

const status = ref('')
const say = (text: string) => { status.value = text }

const over = (e: MDragEvent) => say(e.target ? `${e.accepted ? 'Into' : 'Not into'} ${e.target}` : 'Outside')
function drop(e: MDragEvent) {
  move(e.source as string, e.target as string)
  say('Moved')
}
</script>

<template>
  <!-- MDrag has no hold-progress event -->
  <MDrag
    v-slot="{ state }"
    @start="(e) => say(`Carrying ${e.source}`)"
    @over="over"
    @drop="drop"
    @cancel="(e) => say(`Nothing moved (${e.reason})`)"
  >
    <p v-drag-source="'rose'">rose</p>
    <p v-drop-target="'lessons'">lessons {{ state.over === 'lessons' && state.accepted ? '(release)' : '' }}</p>
    <p role="status">{{ status }}</p>
  </MDrag>
</template>
