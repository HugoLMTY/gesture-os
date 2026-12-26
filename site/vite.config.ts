import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { community } from './community-vite.ts'
import { liveExamples, sourceAliases } from './examples-vite.ts'
import { guideWalks } from './guide-walk.ts'
import { mediapipeWasm } from './mediapipe-vite'

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))

// Two builds into the same dist/ (see `npm run build`):
// - the site: the public page, the Community one and the API reference, on the published gesture-os;
// - `--mode stage`: docs/stage.html, the page a live example runs in, on this repository's src/.
// The dev server serves all of them at once, on src/.
export default defineConfig(({ command, mode }) => {
  const stage = mode === 'stage'
  const sources = stage || command === 'serve'
  return {
    // Served from a sub-path on GitHub Pages.
    base: './',
    plugins: [vue(), community(), mediapipeWasm(import.meta.dirname), liveExamples(), guideWalks()],
    resolve: {
      alias: sources ? sourceAliases() : [],
      // The examples and src/ sit outside this folder: these packages are always taken from here.
      dedupe: ['vue', 'mastok', '@lucide/vue', '@mediapipe/tasks-vision', 'three'],
    },
    publicDir: stage ? false : 'public',
    build: {
      emptyOutDir: !stage,
      assetsDir: stage ? 'stage-assets' : 'assets',
      rollupOptions: {
        input: (stage ? ['docs/stage.html'] : ['index.html', 'community/index.html', 'docs/index.html']).map(here),
      },
    },
    // mastok ships its Vue sources: Vite compiles them like the ones of this folder.
    optimizeDeps: { exclude: ['mastok', 'mastok/apps', 'mastok/drag', 'mastok/handoff', 'mastok/hands', 'mastok/home', 'mastok/layout', 'mastok/notes', 'mastok/pages', 'mastok/presence', 'mastok/space'] },
    server: { port: 5199, fs: { allow: [here('..')] } },
  }
})
