<script setup lang="ts">
import { providePages } from 'gesture-os/pages/vue'
import { MPages, MPagesNav } from 'mastok/pages'

providePages({
  pages: [{ id: 'home', name: 'Home' }, { id: 'music', name: 'Music' }, { id: 'photos', name: 'Photos' }],
  config: { idleMs: 60_000, idlePage: 'home' },         // back to the home page after a minute without input
})
</script>

<template>
  <div style="display: grid; grid-template-rows: 1fr auto; justify-items: center; height: 400px">
    <MPages>                                              <!-- drag with a mouse, a finger, a pen -->
      <template #default="{ page }">
        <h2>{{ page.name }}</h2>
      </template>
    </MPages>
    <MPagesNav />
  </div>
</template>
