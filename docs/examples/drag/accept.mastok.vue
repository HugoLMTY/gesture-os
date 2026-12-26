<script setup lang="ts">
import { reactive } from 'vue'
declare function say(text: string): void
// ---8<---
import { MDrag, vDragSource, vDropTarget, type MDragEvent } from 'mastok/drag'

const parent = reactive<Record<string, string>>({ lessons: 'root', misc: 'root', rose: 'lessons' })

function canMove(id: string, into: string): boolean {
  if (parent[id] === into) return false
  for (let f: string | undefined = into; f; f = parent[f]) if (f === id) return false
  return true
}

const accept = (source: string, target: string) => canMove(source, target)     // the payloads
const drop = (e: MDragEvent) => { parent[e.source as string] = e.target as string }
const cancel = (e: MDragEvent) => { if (e.reason === 'refused') say(`It cannot go into ${e.target}`) }
</script>

<template>
  <MDrag :accept="accept" @drop="drop" @cancel="cancel">
    <ul v-drop-target="'root'">
      <li v-for="(into, id) in parent" :key="id" v-drag-source="id">{{ id }} (in {{ into }})</li>
    </ul>
    <div v-drop-target="'misc'">misc</div>
    <div v-drop-target="'lessons'">lessons</div>
  </MDrag>
</template>
