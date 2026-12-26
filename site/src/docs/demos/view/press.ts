import { defineDemo } from '../define'
import { createView, viewCss, viewHtml } from './lib/scene'

let view: ReturnType<typeof createView>

export default defineDemo({
  height: 440,
  html: (s) =>
    viewHtml(s.t(
      'Press a box and hold still a moment, then drag: the box moves, the view does not. A plain drag on a box does nothing. Elsewhere a drag turns the view; held still first, it moves it. Double-click to come back.',
      'Appuyez sur une boîte, restez un instant sans bouger, puis glissez : la boîte bouge, pas la vue. Un glissement direct sur une boîte ne fait rien. Ailleurs il tourne la vue ; après un instant immobile, il la déplace. Double-cliquez pour revenir.',
    )),
  css: viewCss,
  ambient: (s) => {
    const canvas = s.root.querySelector('canvas')!
    view = createView(canvas)
    let held: ReturnType<typeof view.hit> = null
    const partUnder = (x: number, y: number) => {
      const found = view.hit(x, y)
      if (found) held = found
      return !!found
    }
    const startPartDrag = (pointerId: number) => {
      if (!held) return
      view.mark(held.mesh)
      view.dragBox(held.mesh, pointerId)
      s.say(`startPartDrag(${pointerId})`)
    }
    return { canvas, camera: view.viewCamera, partUnder, startPartDrag }
  },
})
