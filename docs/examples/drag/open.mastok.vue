<script setup lang="ts">
import { reactive } from 'vue'
declare function move(id: string, into: string): void
// ---8<---
import { MDrag, vDragSource, vDropTarget, type MDragEvent } from 'mastok/drag'

const folders = [{ id: 'lessons', cards: ['rose'] }, { id: 'misc', cards: ['zebra'] }]
const open = reactive(new Set(['misc']))       // the folders that show their cards

const unfold = (e: MDragEvent) => { open.add(e.target as string) }
const drop = (e: MDragEvent) => move(e.source as string, e.target as string)
</script>

<template>
  <MDrag :open-delay-ms="600" @open="unfold" @drop="drop">
    <ul>
      <li v-for="f in folders" :key="f.id" v-drop-target="f.id">
        {{ f.id }}
        <!-- v-show, not v-if: a source that is being dragged must stay in the page -->
        <ul v-show="open.has(f.id)">
          <li v-for="card in f.cards" :key="card" v-drag-source="card">{{ card }}</li>
        </ul>
      </li>
    </ul>
  </MDrag>
</template>
