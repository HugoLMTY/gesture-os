<script setup lang="ts">
declare function move(id: string, into: string): void
// ---8<---
import { MDrag, vDragSource, vDropTarget, type MDragEvent } from 'mastok/drag'

// outside the template: an object written there is new at each render, and a changed option cancels the drag
const scroll = { zone: 80, speed: 24 }
function chip(source: HTMLElement) {
  const el = document.createElement('div')
  el.className = 'chip'
  el.textContent = source.textContent
  return el
}
const drop = (e: MDragEvent) => move(e.source as string, e.target as string)
</script>

<template>
  <MDrag :ghost="chip" :scroll="scroll" @drop="drop">
    <p v-drag-source="'rose'">rose</p>
    <p v-drop-target="'lessons'">lessons</p>
  </MDrag>
</template>
