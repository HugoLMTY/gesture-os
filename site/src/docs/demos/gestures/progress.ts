import { attach, createGestures, resolveConfig } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 300,
  html: (s) => `
    <div id="board"><p>${s.t('Press and keep still: a ring fills. On this page the long press takes one second.', 'Appuyez sans bouger : un anneau se remplit. Sur cette page, l’appui long dure une seconde.')}</p></div>
    <div id="ring" hidden></div>`,
  css: `
    #board { display: grid; place-items: center; height: 100%; border: 1px dashed var(--border); border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; cursor: pointer; }
    #board p { margin: 0; padding: 16px; color: var(--muted-foreground); text-align: center; pointer-events: none; }
    #ring { position: fixed; top: -32px; left: -32px; width: 64px; height: 64px; border-radius: 50%; background: conic-gradient(var(--primary) calc(var(--p, 0) * 1turn), var(--border) 0); -webkit-mask: radial-gradient(circle, transparent 24px, #000 25px); mask: radial-gradient(circle, transparent 24px, #000 25px); pointer-events: none; }
    #ring[hidden] { display: none; }
  `,
  ambient: (s) => {
    const gestures = createGestures({ config: resolveConfig({ press: { holdMs: 1000 } }).press })
    attach(s.root.querySelector<HTMLElement>('#board')!, gestures)
    gestures.on('held', () => s.say('held'))
    const ring = s.root.querySelector<HTMLElement>('#ring')!
    return { gestures, ring }
  },
})
