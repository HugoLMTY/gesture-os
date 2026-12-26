import type { ModuleDoc } from '../contract'

export default {
  id: 'apps-vue',
  path: 'gesture-os/apps/vue',
  title: { en: 'Applications in Vue', fr: 'Applications avec Vue' },
  summary: {
    en: 'Shares the applications with a Vue component tree, and lets a component be the drawing of one application.',
    fr: 'Partage les applications avec une arborescence de composants Vue, et permet à un composant d’être le dessin d’une application.',
  },
  needs: { en: 'vue ^3.5', fr: 'vue ^3.5' },
  guide: 'apps.md',
  examples: ['apps/vue'],
  example: { file: 'apps/vue' },
  featured: ['provideApps', 'useApps', 'provideAppRun', 'useAppRun', 'useAppRunOrNull'],
  groups: [
    { title: { en: 'The shell', fr: 'La coque de l’application' }, names: ['provideApps', 'useApps', 'appsKey'], types: ['UseApps'], guide: 'apps.md#vue' },
    { title: { en: 'Inside an application', fr: 'Dans une application' }, names: ['provideAppRun', 'useAppRun', 'useAppRunOrNull', 'appRunKey', 'useAppPlace'], types: ['UseAppRun', 'UseAppRunOptions', 'UseAppPlace'], guide: 'apps.md#vue' },
  ],
  notes: {
    provideApps: {
      summary: {
        en: 'Creates the applications for this component and its children, and destroys them with the component. A controller you pass stays yours.',
        fr: 'Crée les applications pour ce composant et ses enfants, et les détruit avec lui. Un contrôleur que vous passez reste le vôtre.',
      },
      examples: [{ file: 'apps/vue' }],
      related: ['useApps', 'createApps', 'provideAppRun'],
      guide: 'apps.md#vue',
    },
    useApps: {
      summary: {
        en: 'Reads the applications in a child component: registered ones, running ones, the one in front and the switcher, as refs. Use it for a launcher or a switcher.',
        fr: 'Lit les applications dans un composant enfant : celles enregistrées, celles en cours, celle au premier plan et le sélecteur, en refs. Pour un lanceur ou un sélecteur.',
      },
      examples: [{ file: 'apps/vue' }],
      related: ['provideApps', 'createApps'],
      guide: 'apps.md#vue',
    },
    provideAppRun: {
      summary: {
        en: 'Says which running application the components below are drawing. Call it in the wrapper around the application’s component.',
        fr: 'Indique quelle application en cours dessinent les composants en dessous. À appeler dans le composant qui entoure celui de l’application.',
      },
      examples: [{ file: 'apps/vue' }],
      related: ['useAppRun', 'useAppRunOrNull'],
      guide: 'apps.md#vue',
    },
    useAppRun: {
      summary: {
        en: 'Connects a component to its application: your pause, resume and snapshot functions are used while it is mounted. Throws outside an application.',
        fr: 'Relie un composant à son application : vos fonctions de pause, de reprise et de sauvegarde servent tant qu’il est monté. Lève une erreur hors d’une application.',
      },
      examples: [{ file: 'apps/vue' }],
      related: ['provideAppRun', 'useAppRunOrNull', 'createApps'],
      guide: 'apps.md#vue',
    },
    useAppRunOrNull: {
      summary: {
        en: 'The same as useAppRun for a component that can also be drawn outside an application: it returns null there and connects nothing.',
        fr: 'Comme useAppRun, pour un composant qui peut aussi être dessiné hors d’une application : il rend alors null et ne relie rien.',
      },
      examples: [{
        code: `import { computed } from 'vue'
import { useAppRunOrNull } from 'gesture-os/apps/vue'

const run = useAppRunOrNull()
const live = computed(() => run?.active.value ?? true)`,
      }],
      related: ['useAppRun', 'provideAppRun'],
      guide: 'apps.md#vue',
    },
  },
} satisfies ModuleDoc
