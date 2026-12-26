import { attach, createGestures } from 'gesture-os'
import type { Marquee } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 320,
  html: (s) => `
    <div id="canvas">
      <p>${s.t('Here the user’s settings say “crossing: leftward”: drag to the left and the rectangle takes what it touches. Shift changes nothing.', 'Ici, les réglages de l’utilisateur disent « crossing : leftward » : vers la gauche, le rectangle prend ce qu’il touche. Maj ne change rien.')}</p>
      <div class="band" hidden></div>
    </div>`,
  css: `
    #canvas { position: relative; display: grid; place-items: center; height: 100%; border: 1px dashed var(--border); border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; cursor: crosshair; }
    #canvas p { margin: 0; padding: 16px; color: var(--muted-foreground); text-align: center; pointer-events: none; }
    .band { position: absolute; border: 1px solid var(--primary); background: color-mix(in srgb, var(--primary) 12%, transparent); pointer-events: none; }
    .band[data-crossing='true'] { border-style: dashed; }
    .band[hidden] { display: none; }
  `,
  ambient: (s) => {
    const canvas = s.root.querySelector<HTMLElement>('#canvas')!
    const band = canvas.querySelector<HTMLElement>('.band')!
    const gestures = createGestures()
    attach(canvas, gestures)
    const preview = (m: Marquee) => {
      const box = canvas.getBoundingClientRect()
      band.hidden = false
      band.dataset.crossing = String(m.crossing)
      Object.assign(band.style, { left: `${m.x - box.left - canvas.clientLeft}px`, top: `${m.y - box.top - canvas.clientTop}px`, width: `${m.width}px`, height: `${m.height}px` })
      s.say(`crossing: ${m.crossing}`)
    }
    for (const type of ['pointerup', 'pointercancel'] as const) addEventListener(type, () => (band.hidden = true))
    const app = { marquee: { crossing: 'leftward-or-shift' as const } }
    const prefs = { marquee: { crossing: 'leftward' as const, minPx: 4 } }
    return { gestures, preview, app, prefs }
  },
})
