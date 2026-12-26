import { Grid3x3, Undo2 } from '@lucide/vue'
import { provideMLayoutIcons } from 'mastok/layout'
import { defineDemo, type DemoStage } from '../define'

/** What the example's `history2` and `view` do on this page: a count, and a grid behind the demo. */
function standIns(s: DemoStage) {
  const state = s.root.querySelector<HTMLElement>('.state')!
  const target = s.root.querySelector<HTMLElement>('#host') ?? s.root
  let undone = 0
  const show = () => (state.textContent = s.t(`Undone ${undone} times`, `Annulé ${undone} fois`))
  show()
  const history2 = {
    undo() {
      undone++
      show()
      s.say('history.undo()')
    },
  }
  let grid = false
  const view = {
    get grid() { return grid },
    set grid(on: boolean) {
      grid = on
      target.toggleAttribute('data-grid', on)
      s.root.querySelector('#grid')?.setAttribute('aria-pressed', String(on))
      s.say(`grid: ${on}`)
    },
  }
  return { history2, view }
}

export default defineDemo({
  height: 320,
  html: (s) => `
    <p class="hint">${s.t('Tap the two buttons. With a keyboard, click in the demo first: Ctrl + Z (⌘ Z) undoes, G turns the grid on and off.', 'Touchez les deux boutons. Au clavier, cliquez d’abord dans la démo : Ctrl + Z (⌘ Z) annule, G affiche ou masque la grille.')}</p>
    <div id="host">
      <p class="state"></p>
      <div class="dock"><button type="button" id="undo">${s.t('Undo', 'Annuler')}</button><button type="button" id="grid">${s.t('Grid', 'Grille')}</button></div>
    </div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; }
    button { min-height: 44px; padding: 0 16px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--foreground); cursor: pointer; }
    #host { position: relative; flex: 1; display: flex; flex-direction: column; justify-content: space-between; align-items: center; padding: 12px; border: 1px dashed var(--border); border-radius: 12px; }
    #host[data-grid] { background: linear-gradient(var(--border) 1px, transparent 1px) 0 0 / 24px 24px, linear-gradient(90deg, var(--border) 1px, transparent 1px) 0 0 / 24px 24px; }
    .state { margin: 0; }
    .dock { display: flex; gap: 8px; touch-action: none; user-select: none; -webkit-user-select: none; }
    #grid[aria-pressed='true'] { border-color: var(--primary); background: var(--primary); color: var(--primary-foreground); }
  `,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    const undoButton = s.root.querySelector<HTMLElement>('#undo')!
    const gridButton = s.root.querySelector<HTMLElement>('#grid')!
    const { history2, view } = standIns(s)
    gridButton.setAttribute('aria-pressed', 'false')
    return { host, undoButton, gridButton, history2, view }
  },
  mastok: {
    height: 320,
    html: '<p class="overlay"></p><p class="state"></p><div data-demo-mount></div>',
    css: `
      #demo { padding: 0; overflow: hidden; }
      #demo[data-grid] { background: linear-gradient(var(--border) 1px, transparent 1px) 0 0 / 24px 24px, linear-gradient(90deg, var(--border) 1px, transparent 1px) 0 0 / 24px 24px; }
      .overlay, .state { position: absolute; z-index: 1; left: 16px; right: 16px; margin: 0; font-size: 12px; pointer-events: none; }
      .overlay { top: 12px; color: var(--muted-foreground); }
      .state { top: 84px; font-size: 14px; }
    `,
    ambient: (s) => {
      s.root.querySelector('.overlay')!.textContent = s.t(
        'Tap Undo or Grid. With a keyboard, click in the demo first: Ctrl + Z (⌘ Z) undoes, G turns the grid on and off.',
        'Touchez Undo ou Grid. Au clavier, cliquez d’abord dans la démo : Ctrl + Z (⌘ Z) annule, G affiche ou masque la grille.',
      )
      const { history2, view } = standIns(s)
      return { history2, view }
    },
    app: (app) => {
      app.mixin({
        beforeCreate() {
          provideMLayoutIcons((name) => ({ 'undo-2': Undo2, 'grid-3x3': Grid3x3 })[name])
        },
      })
    },
  },
})
