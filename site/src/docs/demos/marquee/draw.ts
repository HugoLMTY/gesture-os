import { attach, createGestures } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 320,
  html: (s) => `
    <div id="canvas"><p>${s.t('Drag anywhere. To the left or with Shift, the rectangle turns dashed: it takes what it touches.', 'Glissez n’importe où. Vers la gauche ou avec Maj, le rectangle passe en tirets : il prend ce qu’il touche.')}</p></div>`,
  // The marquee's rules are those of the example's CSS comment.
  css: `
    #canvas { display: grid; place-items: center; height: 100%; border: 1px dashed var(--border); border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; cursor: crosshair; }
    #canvas p { margin: 0; padding: 16px; color: var(--muted-foreground); text-align: center; pointer-events: none; }
    .marquee { position: fixed; pointer-events: none; border: 1px solid var(--primary); background: color-mix(in srgb, var(--primary) 12%, transparent) }
    .marquee[data-crossing='true'] { border-style: dashed; border-color: var(--chart-3); background: color-mix(in srgb, var(--chart-3) 12%, transparent) }
    .marquee[hidden] { display: none; }
  `,
  ambient: (s) => {
    const gestures = createGestures()
    attach(s.root.querySelector<HTMLElement>('#canvas')!, gestures)
    return { gestures }
  },
})
