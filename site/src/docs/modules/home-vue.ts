import type { ModuleDoc } from '../contract'

export default {
  id: 'home-vue',
  path: 'gesture-os/home/vue',
  title: { en: 'Home screen in Vue', fr: 'Écran d’accueil avec Vue' },
  summary: {
    en: 'Shares one home screen with a Vue component tree and gives its document, page and tiles as reactive values.',
    fr: 'Partage un écran d’accueil avec une arborescence de composants Vue et donne son document, sa page et ses tuiles sous forme réactive.',
  },
  needs: { en: 'vue ^3.5', fr: 'vue ^3.5' },
  guide: 'home.md',
  example: {
    code: `// the component that owns the home (script setup)
import { watch } from 'vue'
import { provideHome } from 'gesture-os/home/vue'
const props = defineProps<{ doc: unknown }>()
const home = provideHome({ doc: props.doc, rules: { limits: { columns: 4, rows: 6 } } })
watch(() => props.doc, (doc) => home.setDoc(doc))

// a descendant component (script setup)
import { useHome } from 'gesture-os/home/vue'
const { home, current, tiles } = useHome()
// template: v-for="t in tiles()" :key="t.id" @click="current && home.activate(current, t.id)"`,
  },
  featured: ['provideHome', 'useHome', 'homeKey'],
  groups: [
    { title: { en: 'Providing', fr: 'Fournir' }, names: ['provideHome', 'homeKey'], guide: 'home.md#vue' },
    { title: { en: 'Reading', fr: 'Lire' }, names: ['useHome'], types: ['UseHome'], guide: 'home.md#vue' },
  ],
  notes: {
    provideHome: {
      summary: {
        en: 'Creates the home screen for this component and its children, and destroys it with the component. A home you made yourself stays yours.',
        fr: 'Crée l’écran d’accueil pour ce composant et ses enfants, et le détruit avec lui. Un accueil que vous avez créé reste le vôtre.',
      },
      examples: [{
        code: `import { provideHome } from 'gesture-os/home/vue'

const home = provideHome({ doc, rules: { limits: { columns: 4, rows: 6 } }, apps })
home.on('commit', ({ doc }) => home.setDoc(doc))`,
      }],
      related: ['useHome', 'createHome'],
      guide: 'home.md#vue',
    },
    useHome: {
      summary: {
        en: 'Reads the provided home in a child component: document, pages, current page and orientation as refs, plus the tiles and embeds to draw.',
        fr: 'Lit l’accueil fourni dans un composant enfant : document, pages, page courante et orientation en refs, plus les tuiles et incrustations à dessiner.',
      },
      examples: [{
        code: `import { computed } from 'vue'
import { useHome } from 'gesture-os/home/vue'

const { list, current, limits, tiles } = useHome()
const shown = computed(() => tiles(current.value ?? undefined))`,
      }],
      related: ['provideHome', 'createHome'],
      guide: 'home.md#vue',
    },
    homeKey: {
      summary: {
        en: 'The injection key of the home screen. Use it to provide a home for a whole app, or in a test.',
        fr: 'La clé d’injection de l’écran d’accueil. Pour fournir un accueil à toute une application, ou dans un test.',
      },
      examples: [{
        code: `import { createApp } from 'vue'
import { createHome } from 'gesture-os/home'
import { homeKey } from 'gesture-os/home/vue'

const app = createApp(Root)
app.provide(homeKey, createHome({ rules: { limits: { columns: 4, rows: 6 } } }))`,
      }],
      related: ['provideHome', 'useHome'],
    },
  },
} satisfies ModuleDoc
