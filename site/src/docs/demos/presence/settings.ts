import { createCommands } from 'gesture-os'
import { createPresence } from 'gesture-os/presence'
import { defineDemo } from '../define'
import { KIT_CSS, find, onAct } from '../handoff/lib/kit'
import { pair } from './lib/people'

export default defineDemo({
  height: 440,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('Grace is simulated. What she changes on her screen, zoom or grid, is applied on yours.', 'Grace est simulée. Ce qu’elle change sur son écran, zoom ou grille, s’applique au vôtre.')}</p>
      <div class="kit-cols">
        <section class="kit-screen"><strong>${s.t('This screen', 'Cet écran')}</strong><div class="view" data-mine><span></span></div><div class="kit-bar"><button type="button" data-act="my-grid">${s.t('Toggle my grid', 'Basculer ma grille')}</button></div></section>
        <section class="kit-screen kit-other">
          <strong>Grace (${s.t('simulated', 'simulée')})</strong>
          <p data-theirs></p>
          <div class="kit-bar">
            <button type="button" data-act="in">Zoom +</button>
            <button type="button" data-act="out">Zoom −</button>
            <button type="button" data-act="grid">${s.t('Grid', 'Grille')}</button>
          </div>
        </section>
      </div>
    </div>`,
  css: `${KIT_CSS}
    .view { display: grid; place-items: center; flex: 1; min-height: 80px; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; }
    .view[data-grid] { background-image: linear-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, var(--border) 1px, transparent 1px); background-size: 20px 20px; }
    .view span { padding: 8px; border-radius: 8px; background: var(--primary); color: var(--primary-foreground); }
  `,
  ambient: (s) => {
    const { hub, transport } = pair('Desk', 'Alan', 'elsewhere')
    const os = createCommands()
    const hers = { zoom: 1, grid: false }
    const theirs = find(s.root, '[data-theirs]')
    const tell = () => (theirs.textContent = `zoom ${hers.zoom}, grid ${hers.grid}`)
    os.value('zoom', { range: [0.5, 4], get: () => hers.zoom, set: (v: number) => ((hers.zoom = v), tell()) })
    os.toggle('grid', { get: () => hers.grid, set: (v: boolean) => ((hers.grid = v), tell()) })
    createPresence({ transport: hub.join({ name: 'Grace' }), session: 'project-42', os, settings: ['zoom', 'grid'] })
    tell()
    const step = (by: number) => os.run('zoom', { to: Math.min(4, Math.max(0.5, hers.zoom + by)) })
    onAct(s.root, 'in', () => step(0.5))
    onAct(s.root, 'out', () => step(-0.5))
    onAct(s.root, 'grid', () => os.run('grid'))

    const view = { zoom: 1, grid: false }
    const el = find(s.root, '[data-mine]')
    const redraw = () => {
      el.toggleAttribute('data-grid', view.grid)
      el.querySelector('span')!.textContent = `zoom ${view.zoom}`
      el.querySelector('span')!.style.scale = String(0.6 + view.zoom * 0.4)
    }
    redraw()
    return { transport, view, redraw }
  },
  ready: (s, module) => {
    onAct(s.root, 'my-grid', () => (module.toggleGrid as () => void)())
  },
})
