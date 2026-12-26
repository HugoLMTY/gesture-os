<script setup lang="ts">
import { ref } from 'vue'
import { providePages } from 'gesture-os/pages/vue'
import { MPages, MPagesNav } from 'mastok/pages'

const names = [{ id: 'home', name: 'Home' }, { id: 'music', name: 'Music' }, { id: 'drafts', name: 'Drafts' }]
const pages = providePages({ pages: names.map((p) => ({ ...p, on: p.id !== 'drafts' })) })

const drafts = ref(false)
const toggle = () => {
  drafts.value = !drafts.value
  pages.setPages(names.map((p) => ({ ...p, on: p.id !== 'drafts' || drafts.value })))
}
</script>

<template>
  <div style="display: grid; grid-template-rows: auto 1fr auto; justify-items: center; height: 400px">
    <button type="button" @click="toggle">{{ drafts ? 'Hide' : 'Show' }} drafts</button>
    <MPages>
      <template #default="{ page }"><h2>{{ page.name }}</h2></template>
    </MPages>
    <MPagesNav />                                         <!-- follows the list -->
  </div>
</template>
