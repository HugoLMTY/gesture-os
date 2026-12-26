declare const host: HTMLElement
// ---8<---
import { createApp, defineComponent, h, ref, shallowRef } from 'vue'
import { provideAppRun, provideApps, useApps, useAppRun } from 'gesture-os/apps/vue'

// an application drawn by Vue: a definition with no `mount`, and the component binds its own hooks
const Counter = defineComponent(() => {
  const root = shallowRef<HTMLElement | null>(null)
  const n = ref(0)
  const { active, context } = useAppRun({ snapshot: () => n.value }, { el: root })
  n.value = (context.value?.state as number | undefined) ?? 0
  return () => h('button', { ref: root, disabled: !active.value, onClick: () => n.value++ }, n.value)
})

// says which run the component below draws
const Run = defineComponent({
  props: { run: { type: String, required: true } },
  setup(props) {
    provideAppRun(props.run)
    return () => h(Counter)
  },
})

const Front = defineComponent(() => {
  const { front } = useApps()
  return () => (front.value ? h(Run, { key: front.value, run: front.value }) : h('p', 'Home'))
})

createApp(defineComponent(() => {
  const apps = provideApps()                     // destroyed with the component
  apps.register({ id: 'counter', name: 'Counter' })
  apps.open('counter')
  return () => h(Front)
})).mount(host)
