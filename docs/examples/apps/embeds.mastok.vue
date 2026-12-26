<script setup lang="ts">
import { defineComponent, h } from 'vue'
import { provideApps } from 'gesture-os/apps/vue'
import { MAppStage, vueApp } from 'mastok/apps'

const Sky = defineComponent(() => () => h('p', 'A moving sky'))

const apps = provideApps()
apps.register(vueApp({ id: 'sky', name: 'Sky', component: Sky }))
apps.embed('sky', 'wall', { role: 'backdrop' }).setActive(true)
</script>

<template>
  <div style="position: relative; height: 400px">
    <MAppStage role="backdrop" />
  </div>
</template>
