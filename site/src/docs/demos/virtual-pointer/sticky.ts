import type { VirtualPointer } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 320,
  html: (s) => `
    <p class="hint">${s.t('Press a button and keep still, shaking a little is fine: it activates after 0.8 s. Slide off it and the press is cancelled.', 'Appuyez sur un bouton et restez dessus, trembler un peu ne gêne pas : il s’active après 0,8 s. Glissez hors de lui et l’appui est annulé.')}</p>
    <div class="row">
      <button type="button">${s.t('Open', 'Ouvrir')}</button>
      <button type="button">${s.t('Close', 'Fermer')}</button>
    </div>
    <div id="ring"></div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; }
    .row { flex: 1; display: flex; gap: 32px; align-items: center; justify-content: center; }
    .row button { width: 112px; height: 96px; border: 2px solid var(--border); border-radius: 16px; background: var(--card); color: var(--foreground); cursor: pointer; }
    .row button[data-on] { border-color: var(--primary); background: var(--primary); color: var(--primary-foreground); }
    #ring { position: fixed; top: -32px; left: -32px; width: 64px; height: 64px; border-radius: 50%; background: conic-gradient(var(--primary) calc(var(--p, 0) * 1turn), transparent 0); -webkit-mask: radial-gradient(circle, transparent 24px, #000 25px); mask: radial-gradient(circle, transparent 24px, #000 25px); pointer-events: none; }
  `,
  ambient: (s) => {
    const ring = s.root.querySelector<HTMLElement>('#ring')!
    const activate = (target: unknown) => {
      const button = (target as Element).closest('button')
      button?.toggleAttribute('data-on')
      s.say(button ? `activate(${button.textContent})` : 'activate(background)')
    }
    return { ring, activate }
  },
  ready: (stage, module) => {
    const cursor = module.cursor as VirtualPointer
    const ring = stage.root.querySelector<HTMLElement>('#ring')!
    const at = (e: PointerEvent) => {
      cursor.move(e.clientX, e.clientY)
      ring.style.translate = `${e.clientX}px ${e.clientY}px`
    }
    stage.root.addEventListener('pointerdown', (e) => {
      at(e)
      cursor.down()
    })
    stage.root.addEventListener('pointermove', at)
    stage.root.addEventListener('pointerup', () => cursor.up())
    stage.root.addEventListener('pointercancel', () => cursor.cancel())
    stage.root.addEventListener('contextmenu', (e) => e.preventDefault())
  },
})
