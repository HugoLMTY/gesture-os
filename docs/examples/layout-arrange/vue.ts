import type { Layout } from 'gesture-os/layout'
declare const layout: Layout
declare const menuEl: HTMLElement
// ---8<---
import { createApp, defineComponent, h } from 'vue'
import { createArrangements } from 'gesture-os/layout'
import { useArrangements } from 'gesture-os/layout/vue'

const arrangements = createArrangements(layout)        // yours: the composable only reads it

const Menu = defineComponent({
  setup() {
    const state = useArrangements(arrangements)        // a ref, updated on every change
    return () => h('div', [
      ...state.value.list.map((a) => h('button', {
        key: a.id,
        'aria-pressed': state.value.active?.id === a.id,
        onClick: () => arrangements.choose(a.id),
      }, a.name)),
      h('button', { onClick: () => arrangements.save() }, 'Save'),
    ])
  },
})

createApp(Menu).mount(menuEl)
