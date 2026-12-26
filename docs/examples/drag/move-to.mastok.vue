<script setup lang="ts">
import { ref } from 'vue'
declare function canMove(id: string, into: string): boolean
declare function move(id: string, into: string): void
// ---8<---
import {
  MDrag, MMoveSheet, vDragSource, vDropTarget,
  type MDragEvent, type MoveDestination,
} from 'mastok/drag'

const cards = ['rose', 'zebra']
const folders: MoveDestination[] = [                       // the tree, flattened, in reading order
  { id: 'root', label: 'Library', depth: 0 },
  { id: 'lessons', label: 'Lessons', depth: 1 },
]
const moving = ref<string>()
const open = ref(false)

const accept = (card: string, folder: string) => canMove(card, folder)
const drop = (e: MDragEvent) => move(e.source as string, e.target as string)
const choose = (folder: MoveDestination) => move(moving.value!, folder.id)
function ask(card: string) {
  moving.value = card
  open.value = true
}
</script>

<template>
  <MDrag :accept="accept" @drop="drop">
    <ul>
      <li v-for="card in cards" :key="card" v-drag-source="card">
        {{ card }} <button type="button" @click="ask(card)">Move to…</button>
      </li>
    </ul>
    <div v-for="f in folders" :key="f.id" v-drop-target="f.id">{{ f.label }}</div>
  </MDrag>
  <!-- the same `accept` greys what refuses; the sheet speaks the browser's language (createMastok chooses) -->
  <MMoveSheet
    v-model:open="open"
    :destinations="folders"
    :source="moving"
    :item="moving"
    :accept="accept"
    @move="choose"
  />
</template>
