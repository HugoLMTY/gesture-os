<script setup lang="ts">
import { defineComponent, h, onBeforeUnmount, ref } from 'vue'
import { provideApps } from 'gesture-os/apps/vue'
import { MAppStage, vueApp } from 'mastok/apps'

const Clock = defineComponent(() => {
  const time = ref('')
  const timer = setInterval(() => (time.value = new Date().toLocaleTimeString()), 1000)
  onBeforeUnmount(() => clearInterval(timer))
  return () => h('p', time.value)
})

const apps = provideApps()
apps.register(vueApp({ id: 'clock', name: 'Clock', component: Clock }))
apps.open('clock')
</script>

<template>
  <div style="height: 400px">
    <MAppStage />
  </div>
</template>
