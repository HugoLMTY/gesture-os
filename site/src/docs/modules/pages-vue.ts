import type { ModuleDoc } from '../contract'

export default {
  id: 'pages-vue',
  path: 'gesture-os/pages/vue',
  title: { en: 'Pages in Vue', fr: 'Pages avec Vue' },
  summary: {
    en: 'Shares one pages controller with a Vue component tree and gives its state as refs.',
    fr: 'Partage un contrôleur de pages avec une arborescence de composants Vue et donne son état sous forme de refs.',
  },
  needs: { en: 'vue ^3.5', fr: 'vue ^3.5' },
  guide: 'pages.md',
  example: {
    code: `// the component that owns the pages (script setup)
import { providePages } from 'gesture-os/pages/vue'
const pages = providePages({ pages: [{ id: 'home' }, { id: 'media' }] })

// a descendant component (script setup)
import { usePages } from 'gesture-os/pages/vue'
const { list, current, index, drag } = usePages()
// template: :style="{ transform: \`translateX(\${-(index + drag.offset) * 100}%)\` }"`,
  },
  featured: ['providePages', 'usePages', 'pagesKey'],
  groups: [
    { title: { en: 'Providing', fr: 'Fournir' }, names: ['providePages', 'pagesKey'], guide: 'pages.md#vue' },
    { title: { en: 'Reading', fr: 'Lire' }, names: ['usePages'], types: ['UsePages'], guide: 'pages.md#vue' },
  ],
  notes: {
    providePages: {
      summary: {
        en: 'Creates the pages for this component and its children, and destroys them with the component. You can also pass a controller you made, which you then destroy yourself.',
        fr: 'Crée les pages pour ce composant et ses enfants, et les détruit avec lui. Vous pouvez aussi passer un contrôleur que vous avez créé ; c’est alors à vous de le détruire.',
      },
      examples: [{
        code: `import { watch } from 'vue'
import { providePages } from 'gesture-os/pages/vue'

const pages = providePages({ pages: list.value, config: { idleMs: 60_000 } })
watch(list, (next) => pages.setPages(next))`,
      }],
      related: ['usePages', 'createPages'],
      guide: 'pages.md#vue',
    },
    usePages: {
      summary: {
        en: 'Reads the provided pages in a child component: the list, the current page, its rank and the drag, as refs. Throws if no ancestor called providePages.',
        fr: 'Lit les pages fournies dans un composant enfant : la liste, la page courante, son rang et le glissement, en refs. Lève une erreur si aucun ancêtre n’a appelé providePages.',
      },
      examples: [{
        code: `import { usePages } from 'gesture-os/pages/vue'

const { pages, list, current } = usePages()
const open = (id: string) => pages.go(id)`,
      }],
      related: ['providePages', 'createPages'],
      guide: 'pages.md#vue',
    },
    pagesKey: {
      summary: {
        en: 'The injection key of the pages. Use it to provide a controller for a whole app, or in a test.',
        fr: 'La clé d’injection des pages. Pour fournir un contrôleur à toute une application, ou dans un test.',
      },
      examples: [{
        code: `import { createApp } from 'vue'
import { createPages } from 'gesture-os/pages'
import { pagesKey } from 'gesture-os/pages/vue'

const app = createApp(Root)
app.provide(pagesKey, createPages({ pages: [{ id: 'home' }] }))`,
      }],
      related: ['providePages', 'usePages'],
    },
  },
} satisfies ModuleDoc
