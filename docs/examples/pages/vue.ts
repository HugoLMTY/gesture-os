declare const root: HTMLElement
// ---8<---
import { createApp, defineComponent, h, watch, ref } from 'vue'
import { providePages, usePages } from 'gesture-os/pages/vue'

const Track = defineComponent(() => {
  const { pages, list, current, index, drag } = usePages()       // all but `pages` are refs
  return () => h('div', [
    h('div', { style: { transform: `translateX(${-(index.value + drag.value.offset) * 100}%)`, display: 'flex' } },
      list.value.map((p) => h('section', { key: p.id, style: { flex: '0 0 100%' } }, p.name))),
    h('button', { onClick: () => pages.next() }, `Next (${current.value})`),
  ])
})

createApp(defineComponent(() => {
  const list = ref([{ id: 'home', name: 'Home' }, { id: 'music', name: 'Music' }])
  const pages = providePages({ pages: list.value })              // destroyed with this component
  watch(list, (next) => pages.setPages(next), { deep: true })    // the options are read once: tell it about changes
  return () => h(Track)
})).mount(root)
