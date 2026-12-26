<script setup lang="ts">
declare function addModel(model: string, x: number, y: number): void
// ---8<---
import { MDrag, vDragSource, vDropTarget, type MDragEvent } from 'mastok/drag'

const models = ['lamp', 'desk']
const drop = (e: MDragEvent) => addModel(e.source as string, e.x, e.y)
</script>

<template>
  <!-- the sources are inside MDrag; the canvas, a target, may be anywhere -->
  <MDrag @drop="drop">
    <ul>
      <li v-for="model in models" :key="model" v-drag-source="model">{{ model }}</li>
    </ul>
  </MDrag>
  <canvas v-drop-target="'view'" />
</template>
