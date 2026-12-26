<!-- App.vue: the root component -->
<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { localStorageStore } from 'gesture-os/panels'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat, vFloatObstacle, vFloatOpener } from 'mastok'

// once. usePanels() is for components below this one: here, use what providePanels returns
const panels = providePanels({ store: localStorageStore('app.panels.v1'), autosave: false })

const version = shallowRef(0)
panels.on('change', () => { version.value++ })
const dirty = shallowRef(false)
panels.on('dirty', (d) => { dirty.value = d })
const list = computed(() => (version.value, panels.list().map((p) => p.id)))
</script>

<template>
  <div style="position: relative; height: 480px">
    <nav v-float-obstacle>
      <button v-for="id in list" :key="id" v-float-opener="id" @click="panels.get(id)?.toggle()">{{ id }}</button>
      <button :disabled="!dirty" @click="panels.save()">Save</button>
    </nav>
    <MFloat id="logs" title="Logs" scrollable>…</MFloat>
  </div>
</template>
