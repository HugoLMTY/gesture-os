<script setup lang="ts">
import type { Places, Presence } from 'gesture-os/presence'
import type { Space } from 'gesture-os/space'
import { MSpacePage, useSpaceLive } from 'mastok/space'

declare const space: Space
declare const places: Places
declare const presence: Presence
// ---8<---
const { holder } = useSpaceLive(space, places.canvas('page', { shown: true }), presence)
</script>

<template>
  <div style="height: 600px">
    <MSpacePage :space="space" :holder="holder" />
  </div>
</template>
