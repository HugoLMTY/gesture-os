import type { ModuleDoc } from '../contract'

export default {
  id: 'panels-vue',
  path: 'gesture-os/panels/vue',
  title: { en: 'Windows in Vue', fr: 'Fenêtres avec Vue' },
  summary: {
    en: 'Vue composables and directives for floating windows: the state is reactive and everything is cleaned up with the component.',
    fr: 'Des composables et des directives Vue pour les fenêtres flottantes : l’état est réactif et tout est nettoyé avec le composant.',
  },
  needs: { en: 'vue ^3.5', fr: 'vue ^3.5' },
  guide: 'panels.md',
  example: {
    code: `import { ref } from 'vue'
import { usePanel } from 'gesture-os/panels/vue'

// in a child of the component that called providePanels()
const root = ref<HTMLElement | null>(null)
const bar = ref<HTMLElement | null>(null)
const grip = ref<HTMLElement | null>(null)

const { panel, state } = usePanel(
  { id: 'logs', width: 280, resize: 'xy' },
  { root, bar, resize: grip },
)
// template: <section v-if="state.visible" ref="root">, ref="bar", ref="grip"`,
  },
  featured: ['providePanels', 'usePanel', 'usePanels', 'vPanelObstacle', 'vPanelOpener'],
  groups: [
    {
      title: { en: 'Composables', fr: 'Composables' },
      guide: 'panels.md#vue',
      names: ['providePanels', 'usePanels', 'usePanel', 'usePanelObstacle', 'usePanelOpener', 'panelsKey'],
      types: ['UsePanels', 'UsePanel', 'PanelParts', 'PanelSnapshot'],
    },
    {
      title: { en: 'Directives', fr: 'Directives' },
      guide: 'panels.md#vue',
      names: ['vPanelObstacle', 'vPanelOpener'],
      types: ['PanelObstacleValue', 'PanelOpenerValue'],
    },
  ],
  notes: {
    providePanels: {
      summary: {
        en: 'Creates the windows controller of a zone. Call it in an ancestor of the windows: a component cannot use its own.',
        fr: 'Crée le contrôleur des fenêtres d’une zone. À appeler dans un composant parent des fenêtres : un composant ne peut pas utiliser le sien.',
      },
      examples: [{
        code: `import { providePanels } from 'gesture-os/panels/vue'
import { localStorageStore } from 'gesture-os/panels'

const panels = providePanels({
  store: localStorageStore('app.panels.v1'),
  autosave: false,
})`,
      }],
      related: ['usePanel', 'usePanels', 'createPanels'],
      guide: 'panels.md#vue',
    },
    usePanel: {
      summary: {
        en: 'One window bound to a component: it is mounted while its root element exists (so `v-if` works) and its state is reactive.',
        fr: 'Une fenêtre liée à un composant : elle est montée tant que son élément racine existe (un `v-if` convient) et son état est réactif.',
      },
      examples: [{
        code: `import { ref } from 'vue'
import { usePanel } from 'gesture-os/panels/vue'

const root = ref<HTMLElement | null>(null)
const bar = ref<HTMLElement | null>(null)

const { panel, state } = usePanel({ id: 'logs', width: 280 }, { root, bar })

const close = () => panel.hide()
// state.value.collapsed, state.value.pinned, state.value.visible`,
      }],
      related: ['providePanels', 'usePanels', 'Panel'],
      guide: 'panels.md#vue',
    },
    usePanels: {
      summary: {
        en: 'All the windows, for a toolbar or a menu: the list, whether there are unsaved changes and whether they can be rearranged.',
        fr: 'Toutes les fenêtres, pour une barre d’outils ou un menu : la liste, s’il y a des changements non enregistrés et si on peut les replacer.',
      },
      examples: [{
        code: `import { usePanels } from 'gesture-os/panels/vue'

const { panels, dirty, canRearrange, list } = usePanels()

const save = () => panels.save()
const reset = () => panels.revert()
const toggle = (id: string) => panels.get(id)?.toggle()`,
      }],
      related: ['providePanels', 'usePanel'],
      guide: 'panels.md#vue',
    },
    vPanelObstacle: {
      summary: {
        en: 'A directive that keeps windows off an element. It takes options (`gap`, `snap`) or `false` to switch off.',
        fr: 'Une directive qui empêche les fenêtres de couvrir un élément. Elle prend des options (`gap`, `snap`), ou `false` pour la désactiver.',
      },
      examples: [{
        code: `import { vPanelObstacle } from 'gesture-os/panels/vue'

// in <script setup>, the import is enough:
// <div class="toolbar" v-panel-obstacle />
// <div class="legend" v-panel-obstacle="{ gap: 12, snap: false }" />

// or for the whole app
app.directive('panel-obstacle', vPanelObstacle)`,
      }],
      related: ['usePanelObstacle', 'markObstacle'],
      guide: 'panels.md#obstacles',
    },
    vPanelOpener: {
      summary: {
        en: 'A directive put on the button that opens a window, so that a third quick Escape may close that window.',
        fr: 'Une directive à poser sur le bouton qui ouvre une fenêtre, pour qu’un troisième Échap rapide puisse la fermer.',
      },
      examples: [{
        code: `import { vPanelOpener } from 'gesture-os/panels/vue'

// in <script setup>, the import is enough:
// <button v-panel-opener="'layers'" @click="open">Layers</button>

// or for the whole app
app.directive('panel-opener', vPanelOpener)`,
      }],
      related: ['usePanelOpener', 'markOpener'],
      guide: 'panels.md#escape-collapse-then-close',
    },
  },
} satisfies ModuleDoc
