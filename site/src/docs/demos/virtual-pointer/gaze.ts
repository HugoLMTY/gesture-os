import { defineDemo } from '../define'

export default defineDemo({
  height: 300,
  html: (s) => `
    <p class="hint">${s.t('Your pointer is the eye here. Look at a button (rest on it) for 0.8 s: it switches, with no click.', 'Ici, votre pointeur fait le regard. Regardez un bouton (restez dessus) 0,8 s : il bascule, sans clic.')}</p>
    <div class="row">
      <button type="button" data-pick="light">${s.t('Light', 'Lampe')}</button>
      <button type="button" data-pick="music">${s.t('Music', 'Musique')}</button>
    </div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; }
    .row { flex: 1; display: flex; gap: 32px; align-items: center; justify-content: center; }
    [data-pick] { width: 112px; height: 112px; border: 2px solid var(--border); border-radius: 20px; background: var(--card); color: var(--foreground); }
    [data-pick][data-on] { border-color: var(--primary); background: var(--primary); color: var(--primary-foreground); }
  `,
  ambient: (s) => {
    const pick = (x: number, y: number) => document.elementFromPoint(x, y)?.closest('[data-pick]') ?? null
    const activate = (target: unknown) => {
      const button = target as HTMLElement
      button.toggleAttribute('data-on')
      s.say(`activate(${button.dataset.pick})`)
    }
    return { pick, activate }
  },
  ready: (stage, module) => {
    const onGaze = module.onGaze as (x: number, y: number) => void
    const look = (e: PointerEvent) => onGaze(e.clientX, e.clientY)
    stage.root.addEventListener('pointermove', look)
    stage.root.addEventListener('pointerdown', look)
    // The eye went elsewhere: the dwell in progress is cancelled.
    stage.root.addEventListener('pointerleave', () => onGaze(-1000, -1000))
    stage.root.addEventListener('pointercancel', () => onGaze(-1000, -1000))
  },
})
