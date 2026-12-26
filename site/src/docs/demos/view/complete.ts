import type { V3 } from 'gesture-os/view'
import { defineDemo } from '../define'
import { createView, onTap, viewCss, viewHtml } from './lib/scene'

export default defineDemo({
  height: 480,
  html: (s) =>
    viewHtml(
      s.t(
        'Drag the red box to move it; drag elsewhere to turn, wheel to zoom. Tap a box: the view turns about it. The view is kept after a reload.',
        'Glissez la boîte rouge pour la déplacer ; ailleurs, glissez pour tourner, molette pour zoomer. Touchez une boîte : la vue tourne autour d’elle. La vue est gardée au rechargement.',
      ),
      `<div class="bar"><button type="button">${s.t('Reset the view', 'Revenir à la vue de départ')}</button><label><input type="checkbox"> ${s.t('Drag moves', 'Glisser déplace')}</label></div>`,
    ),
  css: `
    ${viewCss}
    .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
    .bar button { min-height: 44px; padding: 0 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--foreground); cursor: pointer; }
    .bar label { display: flex; align-items: center; gap: 8px; min-height: 44px; }
    .bar input { width: 20px; height: 20px; margin: 0; }
  `,
  ambient: (s) => {
    const canvas = s.root.querySelector('canvas')!
    const resetButton = s.root.querySelector('button')!
    const panToggle = s.root.querySelector('input')!
    const view = createView(canvas)
    const movable = view.boxes[2]!
    view.single(movable)
    let selected: (typeof view.boxes)[number] | null = null
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button === 0 && view.hit(e.clientX, e.clientY)?.mesh === movable) view.dragBox(movable, e.pointerId)
    })
    onTap(canvas, (e) => {
      selected = (view.hit(e.clientX, e.clientY)?.mesh as (typeof view.boxes)[number] | undefined) ?? null
      view.mark(selected)
    })
    const scene3d = {
      pose: view.pose,
      setPose: view.setPose,
      ray: view.viewCamera.ray,
      pick: (x: number, y: number) => {
        const found = view.hit(x, y)
        return found ? { point: found.point, movable: found.mesh === movable } : null
      },
      boxes: () =>
        view.boxes.map((mesh) => {
          const { x, y, z } = mesh.position
          const { width, height, depth } = mesh.geometry.parameters
          return { min: [x - width / 2, y - height / 2, z - depth / 2] as V3, max: [x + width / 2, y + height / 2, z + depth / 2] as V3 }
        }),
      selection: () => (selected ? (selected.position.toArray() as V3) : null),
      render: view.draw,
    }
    return { canvas, resetButton, panToggle, scene3d }
  },
})
