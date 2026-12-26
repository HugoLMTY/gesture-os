import { defineDemo } from '../define'
import { createView, viewCss, viewHint, viewHtml } from './lib/scene'

export default defineDemo({
  height: 420,
  html: (s) => viewHtml(viewHint(s.t)),
  css: viewCss,
  ambient: (s) => {
    const canvas = s.root.querySelector('canvas')!
    const view = createView(canvas)
    return { canvas, camera: view.camera, target: view.target, scene: view.scene, renderer: view.renderer, raycaster: view.raycaster }
  },
})
