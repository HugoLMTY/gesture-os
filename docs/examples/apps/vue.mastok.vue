<script setup lang="ts">
import { defineComponent, h, ref } from 'vue'
import { provideApps, useAppRun } from 'gesture-os/apps/vue'
import { MAppStage, vueApp } from 'mastok/apps'

const Counter = defineComponent({
  props: { active: Boolean, step: { type: Number, default: 1 } },
  setup(props) {
    const n = ref(0)
    const { context } = useAppRun({ snapshot: () => n.value })
    n.value = (context.value?.state as number | undefined) ?? 0
    return () => h('button', { disabled: !props.active, onClick: () => (n.value += props.step) }, n.value)
  },
})

const apps = provideApps()
// MAppStage draws the component, and gives it `active` and your `props(run)`
apps.register(vueApp({ id: 'counter', name: 'Counter', component: Counter, props: () => ({ step: 5 }) }))
apps.open('counter')
</script>

<template>
  <div style="height: 400px">
    <MAppStage />
  </div>
</template>
