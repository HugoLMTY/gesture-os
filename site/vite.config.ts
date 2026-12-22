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
      // Two pages: the public one and the Community one.
      input: ['index.html', 'community/index.html'].map((page) => fileURLToPath(new URL(page, import.meta.url))),
    },
  },
  // mastok ships its Vue sources: Vite compiles them like the ones of this folder.
  optimizeDeps: { exclude: ['mastok', 'mastok/hands'] },
  server: { port: 5199 },
})
