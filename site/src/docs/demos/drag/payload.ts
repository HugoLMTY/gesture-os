import { defineDemo, type DemoStage } from '../define'
import { base, card, states } from './lib/style'

const hint = (t: DemoStage['t']) =>
  t('Drag a model onto the plan: it is put where you let go.', 'Glissez un modèle sur le plan : il est posé là où vous le lâchez.')

const style = `
  canvas { display: block; width: 100%; height: 220px; border: 1px dashed var(--border); border-radius: 12px; }
  canvas[data-gos-over]:not([data-gos-refused]) { outline: 2px solid var(--primary); }
`

/** Draws on the canvas what was added, at the client pixels the example gives. */
const painter = (s: DemoStage) => (model: string, x: number, y: number) => {
  const canvas = s.root.querySelector('canvas')!
  const box = canvas.getBoundingClientRect()
  // Sized on the first drop: a canvas is cleared when its size is set.
  if (canvas.width !== canvas.clientWidth) Object.assign(canvas, { width: canvas.clientWidth, height: canvas.clientHeight })
  const at = canvas.getContext('2d')!
  const css = getComputedStyle(document.body)
  const px = x - box.left - canvas.clientLeft
  const py = y - box.top - canvas.clientTop
  at.fillStyle = css.getPropertyValue('--primary')
  at.beginPath()
  at.arc(px, py, 8, 0, Math.PI * 2)
  at.fill()
  at.fillStyle = css.getPropertyValue('--foreground')
  at.font = '13px sans-serif'
  at.textAlign = 'center'
  at.fillText(model, px, py + 24)
  s.say(`addModel(${model}, ${Math.round(x)}, ${Math.round(y)})`)
}

export default defineDemo({
  height: 440,
  html: (s) => `
    <div class="demo">
      <p class="hint">${hint(s.t)}</p>
      <ul id="parts"><li data-model="lamp">Lamp</li><li data-model="desk">Desk</li></ul>
      <canvas data-view></canvas>
    </div>`,
  css: `
    ${base}
    #parts { display: flex; gap: 8px; }
    #parts li { ${card} cursor: grab; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    ${style}
    ${states}
  `,
  ambient: (s) => {
    const addModel = painter(s)
    return { addModel }
  },
  mastok: {
    inherit: true,
    html: (s) => `<div class="demo"><p class="hint">${hint(s.t)}</p><div data-demo-mount></div></div>`,
    css: `
      [data-demo-mount] ul { display: flex; gap: 8px; margin-bottom: 10px; }
      [data-demo-mount] li { ${card} cursor: grab; }
    `,
  },
})
