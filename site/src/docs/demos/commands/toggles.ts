import { attachKeys, createCommands } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 300,
  html: (s) => `
    <p class="hint">${s.t('The Grid button flips the toggle. With a keyboard (click in the demo first): G for the grid, U for the next unit.', 'Le bouton Grille bascule le réglage. Au clavier (cliquez d’abord dans la démo) : G pour la grille, U pour l’unité suivante.')}</p>
    <div class="row"><button type="button" id="grid" aria-pressed="false">${s.t('Grid', 'Grille')}</button><button type="button" id="units">${s.t('Next unit', 'Unité suivante')}</button></div>
    <div class="view"></div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; }
    button { min-height: 44px; padding: 0 16px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--foreground); cursor: pointer; }
    .row { display: flex; gap: 8px; }
    #grid[aria-pressed='true'] { border-color: var(--primary); background: var(--primary); color: var(--primary-foreground); }
    .view { flex: 1; display: grid; place-items: center; border: 1px dashed var(--border); border-radius: 12px; font-size: 24px; }
    .view[data-grid] { background: linear-gradient(var(--border) 1px, transparent 1px) 0 0 / 24px 24px, linear-gradient(90deg, var(--border) 1px, transparent 1px) 0 0 / 24px 24px; }
  `,
  ambient: (s) => {
    const gridButton = s.root.querySelector<HTMLButtonElement>('#grid')!
    const area = s.root.querySelector<HTMLElement>('.view')!
    const os = createCommands({ bindings: { grid: ['key:G'], units: [{ trigger: 'key:U', step: 1 }] } })
    attachKeys(window, os)
    let grid = false
    let units = 'mm'
    const show = () => {
      area.textContent = units
      area.toggleAttribute('data-grid', grid)
    }
    show()
    const view = {
      get grid() { return grid },
      set grid(on: boolean) {
        grid = on
        show()
      },
      get units() { return units },
      set units(unit: string) {
        units = unit
        show()
        s.say(`units: ${unit}`)
      },
    }
    s.root.querySelector<HTMLButtonElement>('#units')!.onclick = () => os.run('units', { by: 1 })
    return { os, view, gridButton }
  },
})
