import { defineDemo } from '../define'

type Add = (id: string) => (x: number, y: number, over: boolean) => void

export default defineDemo({
  height: 340,
  html: (s) => `
    <p class="hint">${s.t('Rest the pointer (or a finger) on the button, without pressing: the gauge fills. Move away and it drains.', 'Posez le pointeur (ou un doigt) sur le bouton, sans appuyer : la jauge se remplit. Éloignez-vous et elle se vide.')}</p>
    <div class="area"><div id="ring"><div id="button">${s.t('Activate', 'Activer')}<b>0</b></div></div></div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; }
    .area { flex: 1; display: grid; place-items: center; }
    #ring { display: grid; place-items: center; width: 180px; height: 180px; border-radius: 50%; background: conic-gradient(var(--primary) calc(var(--p, 0) * 1turn), var(--border) 0); }
    #button { display: grid; place-content: center; justify-items: center; width: 156px; height: 156px; border-radius: 50%; background: var(--card); }
    #button b { font-size: 24px; }
  `,
  ambient: (s) => {
    const button = s.root.querySelector<HTMLElement>('#button')!
    const ring = s.root.querySelector<HTMLElement>('#ring')!
    const activate = () => {
      const count = button.querySelector('b')!
      count.textContent = String(Number(count.textContent) + 1)
      s.say('activate()')
    }
    return { button, ring, activate }
  },
  ready: (stage, module) => {
    const cursor = (module.addCursor as Add)('you')
    const button = stage.root.querySelector<HTMLElement>('#button')!
    let at: { x: number; y: number } | null = null
    let present = false
    const frame = () => {
      if (at) cursor(at.x, at.y, button.contains(document.elementFromPoint(at.x, at.y)))
      else if (present) cursor(-1000, -1000, false) // away: the press is cancelled
      present = at !== null
      requestAnimationFrame(frame)
    }
    frame()
    const here = (e: PointerEvent) => (at = { x: e.clientX, y: e.clientY })
    stage.root.addEventListener('pointerdown', here)
    stage.root.addEventListener('pointermove', here)
    stage.root.addEventListener('pointerleave', () => (at = null))
    stage.root.addEventListener('pointercancel', () => (at = null))
    stage.root.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'mouse') at = null
    })
  },
})
