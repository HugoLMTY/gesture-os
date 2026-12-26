import { defineDemo } from '../define'

export default defineDemo({
  height: 320,
  html: (s) => `<div id="canvas" data-hint="${s.t('Tap, click or use a pen anywhere in this box', 'Touchez, cliquez ou posez un stylet n’importe où dans ce cadre')}"></div>`,
  css: `
    #canvas { position: relative; height: 100%; overflow: hidden; border: 1px dashed var(--border); border-radius: 12px; cursor: crosshair; touch-action: none; }
    #canvas::before { content: attr(data-hint); position: absolute; inset: 0; display: grid; place-items: center; padding: 16px; color: var(--muted-foreground); text-align: center; pointer-events: none; }
    .dot { position: absolute; width: 20px; height: 20px; margin: -10px 0 0 -10px; border-radius: 50%; background: var(--primary); pointer-events: none; }
  `,
  ambient: (s) => {
    const canvas = s.root.querySelector<HTMLElement>('#canvas')!
    const select = (x: number, y: number) => {
      const box = canvas.getBoundingClientRect()
      const dot = canvas.appendChild(document.createElement('span'))
      dot.className = 'dot'
      dot.style.left = `${x - box.left - canvas.clientLeft}px`
      dot.style.top = `${y - box.top - canvas.clientTop}px`
      s.say(`select(${Math.round(x)}, ${Math.round(y)})`)
    }
    return { canvas, select }
  },
})
