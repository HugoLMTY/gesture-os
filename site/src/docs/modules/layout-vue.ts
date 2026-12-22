import type { ModuleDoc } from '../contract'

export default {
  id: 'layout-vue',
  path: 'gesture-os/layout/vue',
  title: { en: 'Menus in Vue', fr: 'Menus avec Vue' },
  summary: {
    en: 'Gives a layout to Vue components: its view as a ref, and elements registered for as long as their component lives.',
    fr: 'Donne un layout aux composants Vue : sa vue sous forme de ref, et des éléments enregistrés tant que leur composant existe.',
  },
  needs: { en: 'vue ^3.5', fr: 'vue ^3.5' },
  guide: 'layout.md',
  example: {
    code: `// the component that owns the layout (script setup)
import { createLayout } from 'gesture-os/layout'
import { provideLayout } from 'gesture-os/layout/vue'
const host = document.querySelector<HTMLElement>('#app')!
provideLayout(createLayout(host, spec))

// a button component (script setup)
import { ref } from 'vue'
import { useLayoutItem } from 'gesture-os/layout/vue'
const props = defineProps<{ id: string }>()
const el = ref<HTMLButtonElement | null>(null)
useLayoutItem(() => props.id, el)
// template: <button ref="el" type="button">{{ id }}</button>`,
  },
  featured: ['provideLayout', 'useLayout', 'useLayoutItem', 'useLayoutZone', 'watchLayoutState', 'useLayoutObstacle'],
  groups: [
    { title: { en: 'The layout and its state', fr: 'Le layout et son état' }, names: ['provideLayout', 'useLayout', 'watchLayoutState', 'layoutKey'], types: ['UseLayout'], guide: 'layout.md#vue' },
    { title: { en: 'Registering elements', fr: 'Enregistrer les éléments' }, names: ['useLayoutZone', 'useLayoutItem', 'useLayoutObstacle'], guide: 'layout.md#vue' },
  ],
  notes: {
    provideLayout: {
      summary: {
        en: 'Gives a layout you created to this component and its children. You own it: it is not destroyed with the component.',
        fr: 'Donne un layout que vous avez créé à ce composant et à ses enfants. Il reste à vous : il n’est pas détruit avec le composant.',
      },
      examples: [{
        code: `import { onUnmounted } from 'vue'
import { createLayout } from 'gesture-os/layout'
import { provideLayout } from 'gesture-os/layout/vue'

const layout = provideLayout(createLayout(document.querySelector<HTMLElement>('#app')!, spec))
onUnmounted(() => layout.destroy())`,
      }],
      related: ['useLayout', 'createLayout'],
      guide: 'layout.md#vue',
    },
    useLayout: {
      summary: {
        en: 'Reads the provided layout in a child component, with its view as a ref that changes only when something visible does.',
        fr: 'Lit le layout fourni dans un composant enfant, avec sa vue dans une ref qui ne change que si quelque chose de visible change.',
      },
      examples: [{
        code: `import { useLayout } from 'gesture-os/layout/vue'

const { layout, view } = useLayout()
// template: v-for="zone in view.zones" :key="zone.id"`,
      }],
      related: ['provideLayout', 'useLayoutZone', 'useLayoutItem'],
      guide: 'layout.md#vue',
    },
    useLayoutItem: {
      summary: {
        en: 'Registers a button as an item of the layout while it exists, so that its taps and holds are sent to your commands.',
        fr: 'Enregistre un bouton comme élément du layout tant qu’il existe, pour que ses appuis simples et longs arrivent à vos commandes.',
      },
      examples: [{
        code: `import { ref } from 'vue'
import { useLayoutItem } from 'gesture-os/layout/vue'

const props = defineProps<{ item: string; zone: string }>()
const el = ref<HTMLButtonElement | null>(null)
useLayoutItem(() => props.item, el, () => props.zone)`,
      }],
      related: ['useLayoutZone', 'useLayout'],
      guide: 'layout.md#vue',
    },
    useLayoutZone: {
      summary: {
        en: 'Registers the element of a zone while it exists, so that its size counts for panels, insets and available room.',
        fr: 'Enregistre l’élément d’une zone tant qu’il existe, pour que sa taille compte pour les fenêtres, les marges et la place disponible.',
      },
      examples: [{
        code: `import { ref } from 'vue'
import { useLayoutZone } from 'gesture-os/layout/vue'

const el = ref<HTMLElement | null>(null)
useLayoutZone('bottom', el)
// template: <nav ref="el">…</nav>`,
      }],
      related: ['useLayoutItem', 'useLayoutObstacle'],
      guide: 'layout.md#vue',
    },
    watchLayoutState: {
      summary: {
        en: 'Tells the layout to read your app state again whenever it changes. In the component that provides the layout, pass the layout as the second argument.',
        fr: 'Demande au layout de relire l’état de votre application à chaque changement. Dans le composant qui fournit le layout, passez le layout en second argument.',
      },
      examples: [{
        code: `import { reactive } from 'vue'
import { createLayout } from 'gesture-os/layout'
import { provideLayout, watchLayoutState } from 'gesture-os/layout/vue'

const app = reactive({ exploded: false })
const layout = provideLayout(createLayout(host, spec, { state: () => app }))
watchLayoutState(() => app, layout)`,
      }],
      related: ['provideLayout', 'createLayout'],
      guide: 'layout.md#vue',
    },
    useLayoutObstacle: {
      summary: {
        en: 'Reports one of your own elements that covers the view, such as a sheet or a band, so that the menus lose the room it takes.',
        fr: 'Signale un élément à vous qui couvre la vue, comme un tiroir ou un bandeau, pour que les menus perdent la place qu’il prend.',
      },
      examples: [{
        code: `import { ref } from 'vue'
import { useLayoutObstacle } from 'gesture-os/layout/vue'

const band = ref<HTMLElement | null>(null)
useLayoutObstacle('band', band, { edge: 'bottom' })`,
      }],
      related: ['useLayoutZone', 'createLayout'],
      guide: 'layout.md#obstacles-what-is-over-the-view-and-is-not-a-zone',
    },
  },
} satisfies ModuleDoc
