import { attach, createGestures } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 360,
  html: (s) => `
    <div id="canvas">
      <p>${s.t('Drag from the background to select. Hold Ctrl (⌘) to add to the selection, drag leftwards or hold Shift to take what you touch.', 'Partez du fond pour sélectionner. Ctrl (⌘) ajoute à la sélection, glisser vers la gauche ou Maj prend ce que vous touchez.')}</p>
      <div class="item" data-id="a" style="left: 8%; top: 30%">A</div>
      <div class="item" data-id="b" style="left: 40%; top: 24%">B</div>
      <div class="item" data-id="c" style="left: 68%; top: 42%">C</div>
      <div class="item" data-id="d" style="left: 20%; top: 66%">D</div>
      <div class="item" data-id="e" style="left: 56%; top: 70%">E</div>
      <div class="band" hidden></div>
    </div>`,
  css: `
    #canvas { position: relative; height: 100%; overflow: hidden; border: 1px dashed var(--border); border-radius: 12px; touch-action: none; cursor: crosshair; user-select: none; -webkit-user-select: none; }
    #canvas p { margin: 0; padding: 8px 12px; color: var(--muted-foreground); font-size: 12px; pointer-events: none; }
    .item { position: absolute; display: grid; place-items: center; width: 20%; height: 20%; border: 2px solid var(--border); border-radius: 10px; background: var(--card); }
    .item[data-selected] { border-color: var(--primary); background: var(--primary); color: var(--primary-foreground); }
    .band { position: absolute; border: 1px solid var(--primary); background: color-mix(in srgb, var(--primary) 14%, transparent); pointer-events: none; }
    .band[hidden] { display: none; }
  `,
  ambient: (s) => {
    const canvas = s.root.querySelector<HTMLElement>('#canvas')!
    const gestures = createGestures()
    attach(canvas, gestures)
    const items = [...canvas.querySelectorAll<HTMLElement>('.item')].map((element) => ({ id: element.dataset.id!, element }))
    const selected = new Set<string>()
    const show = (ids: Set<string>) => {
      for (const { id, element } of items) element.toggleAttribute('data-selected', ids.has(id))
    }

    // The rectangle on screen is the demo's.
    const band = canvas.querySelector<HTMLElement>('.band')!
    let from: { x: number; y: number } | null = null
    canvas.addEventListener('pointerdown', (e) => (from = { x: e.clientX, y: e.clientY }))
    canvas.addEventListener('pointermove', (e) => {
      if (!from) return
      const box = canvas.getBoundingClientRect()
      band.hidden = false
      Object.assign(band.style, {
        left: `${Math.min(from.x, e.clientX) - box.left - canvas.clientLeft}px`,
        top: `${Math.min(from.y, e.clientY) - box.top - canvas.clientTop}px`,
        width: `${Math.abs(e.clientX - from.x)}px`,
        height: `${Math.abs(e.clientY - from.y)}px`,
      })
    })
    for (const type of ['pointerup', 'pointercancel'] as const) {
      addEventListener(type, () => {
        from = null
        band.hidden = true
      })
    }
    return { gestures, items, selected, show }
  },
})
