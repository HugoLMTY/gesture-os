// ---8<---
// In an ancestor (App.vue), once per host area:
import { ref } from 'vue'
import { providePanels, usePanel } from 'gesture-os/panels/vue'
import { localStorageStore } from 'gesture-os/panels'

providePanels({ store: localStorageStore('app.panels.v1') })

// In each panel (Inspector.vue), a child:
const root = ref<HTMLElement | null>(null)
const bar = ref<HTMLElement | null>(null)
const { panel, state } = usePanel({ id: 'inspector', width: 320 }, { root, bar })
// <section v-if="state.visible" ref="root"><header ref="bar">Inspector <button @click="panel.hide()">×</button></header>…</section>
