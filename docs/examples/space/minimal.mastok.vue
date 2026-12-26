<script setup lang="ts">
import { createApps } from 'gesture-os/apps'
import { createSpace } from 'gesture-os/space'
import { MSpacePage } from 'mastok/space'

const apps = createApps()
apps.register({
  id: 'notes',
  name: 'Notes',
  mount(el) {
    el.innerHTML = '<textarea aria-label="Notes"></textarea>'
    return { unmount: () => { el.textContent = '' } }
  },
})

const space = createSpace({
  apps,
  page: {
    v: 1,
    elements: [
      { id: 'notes', kind: 'window', app: 'notes', width: 360, height: 240,
        at: { to: 'page', corner: 'top-left', x: 24, y: 24 } },
    ],
  },
})
space.on('commit', ({ page }) => space.setPage(page))
</script>

<template>
  <div style="height: 600px">
    <MSpacePage :space="space" />
  </div>
</template>
