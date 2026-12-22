import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { mediapipeWasm } from './mediapipe-vite'

export default defineConfig({
  // Served from a sub-path on GitHub Pages.
  base: './',
  plugins: [vue(), mediapipeWasm(import.meta.dirname)],
  // mastok ships its Vue sources: Vite compiles them like the ones of this folder.
  optimizeDeps: { exclude: ['mastok', 'mastok/hands'] },
  server: { port: 5199 },
})
