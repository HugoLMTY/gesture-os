import { defineDemo } from '../define'
import { createView, viewCss, viewHint, viewHtml } from './lib/scene'

export default defineDemo({
  height: 440,
  html: (s) =>
    viewHtml(
      `${viewHint(s.t)} ${s.t('A frame is drawn only when the view changes, and the tooltip waits while it moves.', 'Une image n’est dessinée que quand la vue change, et l’infobulle attend tant qu’elle bouge.')}`,
      '',
      `<p class="count" aria-live="off"></p><p class="tip" hidden>${s.t('A tooltip', 'Une infobulle')}</p>`,
    ),
  css: `
    ${viewCss}
    .count, .tip { position: absolute; margin: 0; padding: 4px 10px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); font-size: 12px; pointer-events: none; }
    .count { top: 8px; left: 8px; }
    .tip { translate: 12px 12px; }
    .tip[hidden] { display: none; }
  `,
  ambient: (s) => {
    const canvas = s.root.querySelector('canvas')!
    const tooltip = s.root.querySelector<HTMLElement>('.tip')!
    const count = s.root.querySelector<HTMLElement>('.count')!
    const view = createView(canvas)
    let frames = 0
    let gesture = ''
    const label = () => (count.textContent = `${s.t('frames drawn', 'images dessinées')}: ${frames}${gesture ? ` · ${gesture}` : ''}`)
    const render = () => {
      frames++
      view.draw()
      label()
    }
    // The camera draws nothing by itself here: the example says when.
    const camera = { ...view.viewCamera, setPose: view.setPose }
    canvas.addEventListener('pointermove', (e) => {
      const box = canvas.getBoundingClientRect()
      tooltip.style.left = `${Math.min(e.clientX - box.left, box.width - 130)}px`
      tooltip.style.top = `${Math.min(e.clientY - box.top, box.height - 50)}px`
    })
    canvas.addEventListener('pointerleave', () => (tooltip.hidden = true))
    new MutationObserver(() => {
      gesture = canvas.dataset.gesture ?? ''
      label()
    }).observe(canvas, { attributes: true, attributeFilter: ['data-gesture'] })
    label()
    return { canvas, camera, render, tooltip }
  },
})
