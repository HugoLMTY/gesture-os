<script setup lang="ts">
import { defineComponent, h, shallowRef } from 'vue'
import { provideApps } from 'gesture-os/apps/vue'
import { MAppIcon, MAppStage, MAppSwitcher, vueApp } from 'mastok/apps'

const Page = (text: string) => defineComponent(() => () => h('p', text))

const apps = provideApps()
apps.register(vueApp({ id: 'notes', name: 'Notes', icon: 'notebook', component: Page('Notes') }))
apps.register(vueApp({ id: 'timer', name: 'Timer', icon: 'timer', component: Page('Timer') }))
// `useApps()` gives these as refs in a descendant; here, in the component that provides, follow the events
const list = shallowRef(apps.list())
const front = shallowRef(apps.front())
apps.on('list', (now) => (list.value = now))
apps.on('front', (e) => (front.value = e.front))
</script>

<template>
  <div style="position: relative; height: 500px">
    <nav style="display: flex; gap: 16px">
      <MAppIcon v-for="app in list" :key="app.id" :app="app" @open="apps.open(app.id)" />
      <button type="button" @click="apps.setSwitcher(true)">Open applications</button>
    </nav>
    <div style="position: relative; height: 400px">
      <MAppStage />
    </div>
    <button v-if="front" type="button" @click="apps.home()">Home</button>
    <MAppSwitcher />
  </div>
</template>
