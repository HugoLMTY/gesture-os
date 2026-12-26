import type { ModuleDoc } from '../contract'

export default {
  id: 'vite',
  path: 'gesture-os/vite',
  title: { en: 'Vite plugin', fr: 'Plugin Vite' },
  summary: {
    en: 'Loads `gesture-os.config.json` into your app, prints its mistakes in the terminal and reloads the page when the file changes.',
    fr: 'Charge `gesture-os.config.json` dans l’application, affiche ses erreurs dans le terminal et recharge la page quand le fichier change.',
  },
  needs: { en: 'Vite', fr: 'Vite' },
  guide: 'configuration.md',
  example: {
    title: { en: 'vite.config.ts', fr: 'vite.config.ts' },
    code: `import { defineConfig } from 'vite'
import gestureOS from 'gesture-os/vite'

export default defineConfig({
  plugins: [gestureOS()],
})`,
    note: {
      en: 'In the app, `import app from \'virtual:gesture-os-config\'` gives the file’s content, `{}` when there is no file.',
      fr: 'Dans l’application, `import app from \'virtual:gesture-os-config\'` donne le contenu du fichier, `{}` quand il n’y en a pas.',
    },
  },
  featured: ['gestureOS'],
  groups: [
    {
      title: { en: 'Plugin', fr: 'Plugin' },
      guide: 'configuration.md#the-vite-plugin',
      names: ['gestureOS'],
      types: ['GestureOSPlugin', 'GestureOSViteOptions'],
    },
  ],
  notes: {
    gestureOS: {
      summary: {
        en: 'The default export. Add it to the Vite plugins to edit gesture delays, tolerances and shortcuts in a JSON file; `file` changes its path.',
        fr: 'L’export par défaut. Ajoutez-le aux plugins Vite pour régler les délais, les tolérances et les raccourcis dans un fichier JSON ; `file` change son chemin.',
      },
      examples: [{
        code: `// vite.config.ts
import { defineConfig } from 'vite'
import gestureOS from 'gesture-os/vite'

export default defineConfig({
  plugins: [gestureOS({ file: 'config/gestures.json' })],
})

// in the app
import app from 'virtual:gesture-os-config'
import { createGestures, resolveConfig } from 'gesture-os'

const gestures = createGestures({ config: () => resolveConfig(app).press })`,
      }],
      related: ['resolveConfig', 'checkConfig'],
      guide: 'configuration.md#the-vite-plugin',
    },
  },
} satisfies ModuleDoc
