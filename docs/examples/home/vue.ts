declare const props: { saved: unknown }
// ---8<---
import { computed, defineComponent, h, watch } from 'vue'
import { provideHome, useHome } from 'gesture-os/home/vue'

export const Screen = defineComponent({
  setup() {
    const home = provideHome({ rules: { limits: { columns: 4, rows: 6 } }, doc: props.saved })   // destroyed with it
    watch(() => props.saved, (doc) => home.setDoc(doc))
    home.on('commit', ({ doc }) => home.setDoc(doc))
    return () => h(Tiles)
  },
})

const Tiles = defineComponent({                              // a descendant
  setup() {
    const { home, current, list, tiles } = useHome()         // refs, except `home` and the two functions
    const shown = computed(() => tiles(current.value ?? undefined))
    return () => [
      ...list.value.map((page) => h('button', { onClick: () => home.pages.go(page.id) }, page.id)),
      ...shown.value.map((t) => h('button', { onClick: () => home.activate(current.value!, t.id) }, t.ref)),
    ]
  },
})
