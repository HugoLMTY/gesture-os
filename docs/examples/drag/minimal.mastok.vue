<script setup lang="ts">
import { reactive } from 'vue'
import { MDrag, vDragSource, vDropTarget, type MDragEvent } from 'mastok/drag'

const lists = reactive([
  { id: 'todo', cards: ['Rose', 'Zebra'] },
  { id: 'done', cards: [] as string[] },
])

function drop(e: MDragEvent) {
  const card = e.source as string                     // what v-drag-source was given
  for (const list of lists) list.cards = list.cards.filter((c) => c !== card)
  lists.find((l) => l.id === e.target)!.cards.push(card)
}
</script>

<template>
  <MDrag @drop="drop">
    <ul v-for="list in lists" :key="list.id" v-drop-target="list.id">
      <li v-for="card in list.cards" :key="card" v-drag-source="card">{{ card }}</li>
    </ul>
  </MDrag>
</template>
