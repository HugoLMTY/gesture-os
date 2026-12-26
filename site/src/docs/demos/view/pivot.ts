import type { V3 } from 'gesture-os/view'
import { defineDemo } from '../define'
import { createView, onTap, viewCss, viewHtml } from './lib/scene'

export default defineDemo({
  height: 420,
  html: (s) =>
    viewHtml(s.t(
      'Tap a box to select it: turning and zooming then keep to its centre. Tap the ground to select nothing. Double-click to come back.',
      'Touchez une boîte pour la sélectionner : tourner et zoomer se font alors autour de son centre. Touchez le sol pour ne rien sélectionner. Double-cliquez pour revenir.',
    )),
  css: viewCss,
  ambient: (s) => {
    const canvas = s.root.querySelector('canvas')!
    const view = createView(canvas)
    let selected: (typeof view.boxes)[number] | null = view.boxes[0] ?? null
    view.mark(selected)
    onTap(canvas, (e) => {
      selected = (view.hit(e.clientX, e.clientY)?.mesh as (typeof view.boxes)[number] | undefined) ?? null
      view.mark(selected)
    })
    const selectionCentre = () => (selected ? (selected.position.toArray() as V3) : null)
    return { canvas, camera: view.viewCamera, selectionCentre }
  },
})
