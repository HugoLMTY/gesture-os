import { reactive } from 'vue'
import { defineDemo } from '../define'

const bin = `
  [data-gos-drop] { display: grid; place-items: center; min-height: 64px; border: 1px dashed var(--border); border-radius: 12px; }
  [data-gos-drag] { display: flex; align-items: center; min-height: 44px; padding: 0 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); cursor: grab; }
`

export default defineDemo({
  height: 460,
  html: (s) => `
    <p class="hint">${s.t('Tap the drawing to select a point. Drag a file onto the bin (with a finger, hold it first).', 'Touchez le dessin pour choisir un point. Faites glisser un fichier sur la corbeille (au doigt, restez d’abord appuyé).')}</p>
    <div id="canvas"></div>
    <div id="library">
      <ul>
        <li data-gos-drag data-id="plan.svg">plan.svg</li>
        <li data-gos-drag data-id="notes.txt">notes.txt</li>
      </ul>
      <div data-gos-drop>${s.t('Bin', 'Corbeille')}</div>
    </div>`,
  // The attribute rules are those of the drag guide.
  css: `
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 12px; }
    #canvas { position: relative; height: 180px; margin-bottom: 12px; overflow: hidden; border: 1px dashed var(--border); border-radius: 12px; touch-action: none; cursor: crosshair; }
    #library ul { display: grid; gap: 8px; margin: 0 0 8px; padding: 0; list-style: none; }
    .dot { position: absolute; width: 16px; height: 16px; margin: -8px 0 0 -8px; border-radius: 50%; background: var(--primary); }
    ${bin}
    [data-gos-dragging] { opacity: .35 }
    [data-gos-drop][data-gos-over]:not([data-gos-refused]) { outline: 2px solid var(--primary) }
    [data-gos-drag-active], [data-gos-drag-active] * { cursor: grabbing !important; user-select: none !important }
    [data-gos-drag] { -webkit-touch-callout: none; user-select: none; -webkit-user-select: none }
  `,
  ambient: (s) => {
    const canvas = s.root.querySelector<HTMLElement>('#canvas')!
    const library = s.root.querySelector<HTMLElement>('#library')!
    const select = (x: number, y: number) => {
      const box = canvas.getBoundingClientRect()
      canvas.querySelector('.dot')?.remove()
      const dot = canvas.appendChild(document.createElement('span'))
      dot.className = 'dot'
      dot.style.left = `${x - box.left - canvas.clientLeft}px`
      dot.style.top = `${y - box.top - canvas.clientTop}px`
      s.say(`select(${Math.round(x)}, ${Math.round(y)})`)
    }
    const remove = (id: string) => {
      library.querySelector(`[data-id="${id}"]`)?.remove()
      s.say(`remove(${id})`)
    }
    return { canvas, library, select, remove }
  },
  mastok: {
    height: 540,
    css: `
      #demo > div > div:first-child { position: relative; margin-bottom: 12px; border: 1px dashed var(--border); border-radius: 12px; cursor: crosshair; }
      #demo ul { display: grid; gap: 8px; margin: 0 0 8px; padding: 0; list-style: none; }
      #demo li { display: flex; align-items: center; min-height: 44px; padding: 0 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); cursor: grab; }
      .dot { position: fixed; z-index: 5; width: 16px; height: 16px; margin: -8px 0 0 -8px; border-radius: 50%; background: var(--primary); pointer-events: none; }
    `,
    html: '',
    ambient: (s) => {
      const files = reactive([
        { id: 'plan.svg', name: 'plan.svg' },
        { id: 'notes.txt', name: 'notes.txt' },
      ])
      const select = (x: number, y: number) => {
        document.querySelector('.dot')?.remove()
        const dot = document.body.appendChild(document.createElement('span'))
        dot.className = 'dot'
        dot.style.left = `${x}px`
        dot.style.top = `${y}px`
        s.say(`select(${Math.round(x)}, ${Math.round(y)})`)
      }
      const remove = (id: string) => {
        const i = files.findIndex((file) => file.id === id)
        if (i >= 0) files.splice(i, 1)
        s.say(`remove(${id})`)
      }
      return { select, remove, files }
    },
  },
})
