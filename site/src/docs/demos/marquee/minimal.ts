import { defineDemo } from '../define'

// Where each box sits, in % of the canvas: it holds on a narrow screen too.
const BOXES = [
  { id: 'a', left: 8, top: 20 },
  { id: 'b', left: 40, top: 14 },
  { id: 'c', left: 68, top: 30 },
  { id: 'd', left: 20, top: 60 },
  { id: 'e', left: 56, top: 66 },
]

export default defineDemo({
  height: 360,
  html: (s) => `
    <div id="canvas">
      <p>${s.t('Drag from the background to draw a rectangle. To the right: boxes wholly inside. To the left: boxes it touches.', 'Partez du fond pour tracer un rectangle. Vers la droite : les boîtes entièrement dedans. Vers la gauche : celles qu’il touche.')}</p>
      ${BOXES.map((b) => `<div class="box" data-box="${b.id}" style="left: ${b.left}%; top: ${b.top}%">${b.id.toUpperCase()}</div>`).join('')}
      <div class="band" hidden></div>
    </div>`,
  css: `
    #canvas { position: relative; height: 100%; overflow: hidden; border: 1px dashed var(--border); border-radius: 12px; touch-action: none; cursor: crosshair; user-select: none; -webkit-user-select: none; }
    #canvas p { margin: 0; padding: 8px 12px; color: var(--muted-foreground); font-size: 12px; pointer-events: none; }
    .box { position: absolute; display: grid; place-items: center; width: 20%; height: 20%; border: 2px solid var(--border); border-radius: 10px; background: var(--card); }
    .box[data-selected] { border-color: var(--primary); background: var(--primary); color: var(--primary-foreground); }
    .band { position: absolute; border: 1px solid var(--primary); background: color-mix(in srgb, var(--primary) 14%, transparent); pointer-events: none; }
  `,
  ambient: (s) => {
    const canvas = s.root.querySelector<HTMLElement>('#canvas')!
    const boxes = [...canvas.querySelectorAll<HTMLElement>('[data-box]')].map((el) => ({
      id: el.dataset.box!,
      // Client pixels, read when the example asks: the frame may have been resized since.
      get x() { return el.getBoundingClientRect().x },
      get y() { return el.getBoundingClientRect().y },
      get width() { return el.getBoundingClientRect().width },
      get height() { return el.getBoundingClientRect().height },
    }))
    const select = (ids: string[]) => {
      for (const el of canvas.querySelectorAll<HTMLElement>('[data-box]')) el.toggleAttribute('data-selected', ids.includes(el.dataset.box!))
      s.say(`select(${JSON.stringify(ids)})`)
    }

    // The rectangle on screen is the demo's: the example only says what it takes.
    const band = canvas.querySelector<HTMLElement>('.band')!
    let from: { x: number; y: number } | null = null
    canvas.addEventListener('pointerdown', (e) => (from = { x: e.clientX, y: e.clientY }))
    canvas.addEventListener('pointermove', (e) => {
      if (!from) return
      const box = canvas.getBoundingClientRect()
      band.hidden = false
      band.style.left = `${Math.min(from.x, e.clientX) - box.left - canvas.clientLeft}px`
      band.style.top = `${Math.min(from.y, e.clientY) - box.top - canvas.clientTop}px`
      band.style.width = `${Math.abs(e.clientX - from.x)}px`
      band.style.height = `${Math.abs(e.clientY - from.y)}px`
    })
    for (const type of ['pointerup', 'pointercancel'] as const) {
      addEventListener(type, () => {
        from = null
        band.hidden = true
      })
    }
    return { canvas, boxes, select }
  },
})
