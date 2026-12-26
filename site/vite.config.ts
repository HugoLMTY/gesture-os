import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { community } from './community-vite.ts'
import { mediapipeWasm } from './mediapipe-vite'

export default defineConfig({
  // Served from a sub-path on GitHub Pages.
  base: './',
  plugins: [vue(), community(), mediapipeWasm(import.meta.dirname)],
  build: {
    rollupOptions: {
      // Three pages: the public one, the Community one and the API reference.
      input: ['index.html', 'community/index.html', 'docs/index.html'].map((page) => fileURLToPath(new URL(page, import.meta.url))),
    },
  },
  // mastok ships its Vue sources: Vite compiles them like the ones of this folder.
  optimizeDeps: { exclude: ['mastok', 'mastok/apps', 'mastok/handoff', 'mastok/hands', 'mastok/home', 'mastok/notes'] },
  server: { port: 5199 },
})
