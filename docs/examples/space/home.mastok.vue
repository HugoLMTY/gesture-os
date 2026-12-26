<script setup lang="ts">
import { createApps } from 'gesture-os/apps'
import { createHome } from 'gesture-os/home'
import { connectSpace, createSpace, spaceKind } from 'gesture-os/space'
import { MHome } from 'mastok/home'
import { MSpacePage } from 'mastok/space'

const apps = createApps()                              // register your applications on it

const home = createHome({
  apps,
  rules: { limits: { columns: 6, rows: 8 }, kinds: { space: spaceKind() } },
  doc: {
    v: 1,
    pages: [
      { id: 'free', kind: 'space', tiles: [], data: { v: 1, elements: [] } },
      { id: 'grid', kind: 'grid', tiles: [] },
    ],
  },
})
home.on('commit', ({ doc }) => home.setDoc(doc))

const space = createSpace({ key: 'free' })
connectSpace(space, home, 'free')
</script>

<template>
  <div style="height: 600px">
    <MHome :home="home">
      <template #page="{ page, active }">
        <MSpacePage v-if="page.id === 'free'" :space="space" :active="active" />
      </template>
    </MHome>
  </div>
</template>
