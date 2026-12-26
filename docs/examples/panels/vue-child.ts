declare const toolbar: import('vue').Ref<HTMLElement | null>
declare const logsButton: import('vue').Ref<HTMLElement | null>
// ---8<---
import { ref } from 'vue'
import { usePanel, usePanelObstacle, usePanelOpener, usePanels } from 'gesture-os/panels/vue'

// a panel component, anywhere below the root
const root = ref<HTMLElement | null>(null)
const bar = ref<HTMLElement | null>(null)
const grip = ref<HTMLElement | null>(null)
const { panel, state } = usePanel({ id: 'logs', width: 280, resize: 'xy' }, { root, bar, resize: grip })
// <section v-if="state.visible" ref="root" class="panel">
//   <header ref="bar" class="bar">Logs <button @click="panel.hide()">×</button></header>
//   <div class="body"><slot /></div>
//   <button v-if="!state.pinned" ref="grip" class="grip" aria-label="Resize" />
// </section>

// a toolbar, also below the root
const { panels, dirty, canRearrange, list } = usePanels()   // dirty, canRearrange and list are refs
usePanelObstacle(toolbar)                                   // or v-panel-obstacle="{ gap: 12 }"
usePanelOpener(logsButton, 'logs')                          // or v-panel-opener="'logs'"
// <button v-for="p in list" :key="p.id" @click="panels.get(p.id)?.toggle()">{{ p.id }}</button>
// <button :disabled="!dirty" @click="panels.save()">Save</button>
// <button :disabled="!canRearrange" @click="panels.rearrange()">Rearrange</button>
