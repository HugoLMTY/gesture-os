import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  // Served from a sub-path on GitHub Pages.
  base: './',
  plugins: [vue()],
  // mastok ships its Vue sources: Vite compiles them like the ones of this folder.
  optimizeDeps: { exclude: ['mastok'] },
  server: { port: 5199 },
})
