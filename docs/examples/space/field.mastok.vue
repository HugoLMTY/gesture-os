<script setup lang="ts">
import { createPointerField } from 'gesture-os'
import { spaceTargetAt, type Space, type SpaceFieldTarget } from 'gesture-os/space'
import { MSpacePage } from 'mastok/space'

declare const space: Space
declare const cursors: { actor: string; x: number; y: number; down: boolean }[]
declare function mapToPage(x: number, y: number): { x: number; y: number } | null
// ---8<---
const field = createPointerField<SpaceFieldTarget>({ targetAt: spaceTargetAt(space), map: mapToPage })

function onFrame() {
  field.sync(cursors)
  requestAnimationFrame(onFrame)
}
requestAnimationFrame(onFrame)
</script>

<template>
  <div style="height: 600px">
    <MSpacePage :space="space" :field="field" />
  </div>
</template>
