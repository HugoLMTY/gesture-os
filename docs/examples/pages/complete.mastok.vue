<script setup lang="ts">
import { onBeforeUnmount } from 'vue'
import { attachKeys, createCommands } from 'gesture-os'
import type { Apps } from 'gesture-os/apps'
import { pageCommands, resolvePagesConfig, type PageDef } from 'gesture-os/pages'
import { providePages } from 'gesture-os/pages/vue'
import { MPages, MPagesNav } from 'mastok/pages'

const { apps, settings } = defineProps<{ apps: Apps; settings: unknown }>()

const LIST: PageDef[] = [{ id: 'home', name: 'Home' }, { id: 'music', name: 'Music' }, { id: 'photos', name: 'Photos' }]
const pages = providePages({ pages: LIST, config: resolvePagesConfig(settings), apps })

const saved = localStorage.getItem('pages')
if (saved) pages.restore(JSON.parse(saved))
pages.on('change', () => localStorage.setItem('pages', JSON.stringify(pages.snapshot())))

const os = createCommands({ bindings: { 'pages.next': ['key:ArrowRight'], 'pages.prev': ['key:ArrowLeft'] } })
const off = [pageCommands(pages, os), attachKeys(window, os)]
onBeforeUnmount(() => off.forEach((undo) => undo()))
</script>

<template>
  <div style="display: grid; grid-template-rows: 1fr auto; justify-items: center; height: 100vh">
    <MPages :pager="{ grab: '.grab' }">
      <template #default="{ page }">
        <h2 class="grab">{{ page.name }}</h2>
      </template>
    </MPages>
    <MPagesNav />
  </div>
</template>
