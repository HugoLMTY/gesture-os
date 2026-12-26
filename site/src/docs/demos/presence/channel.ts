import { createPlaces, type PlaceChannel } from 'gesture-os/presence'
import { defineDemo } from '../define'
import { KIT_CSS, find, onAct } from '../handoff/lib/kit'
import { join, pair } from './lib/people'

export default defineDemo({
  height: 400,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('Grace is simulated and shows the same bench. What she sets or sends on the channel “trial” reaches the example.', 'Grace est simulée et affiche le même établi. Ce qu’elle règle ou envoie sur le canal « trial » arrive dans l’exemple.')}</p>
      <div class="kit-cols">
        <section class="kit-screen">
          <strong>${s.t('This screen', 'Cet écran')}</strong>
          <div class="kit-bar">
            <button type="button" data-act="my-speed">${s.t('Set speed 6', 'Vitesse 6')}</button>
            <button type="button" data-act="my-play">${s.t('Play on Grace’s', 'Lancer chez elle')}</button>
          </div>
          <p data-speed></p>
          <div class="track"><div class="runner"></div></div>
          <p data-played role="status"></p>
        </section>
        <section class="kit-screen kit-other">
          <strong>Grace (${s.t('simulated', 'simulée')})</strong>
          <p data-theirs></p>
          <p data-their-play role="status"></p>
          <div class="kit-bar">
            <button type="button" data-act="faster">${s.t('Faster', 'Plus vite')}</button>
            <button type="button" data-act="slower">${s.t('Slower', 'Moins vite')}</button>
            <button type="button" data-act="play">${s.t('Play', 'Lancer')}</button>
          </div>
        </section>
      </div>
    </div>`,
  css: `${KIT_CSS}
    .track { position: relative; height: 16px; border-radius: 999px; background: var(--muted); }
    .runner { position: absolute; left: 0; width: 16px; height: 16px; border-radius: 50%; background: var(--primary); }
  `,
  ambient: (s) => {
    const { hub, transport } = pair('Desk', 'Alan')
    const me = join(hub, s.t('You', 'Vous'))
    void transport.close()
    const bench = createPlaces({ presence: me }).canvas('bench', { shown: true })
    const her = createPlaces({ presence: join(hub, 'Grace') }).canvas('bench', { shown: true })
    const trial: PlaceChannel<{ speed: number }> = her.channel('trial')
    const theirs = find(s.root, '[data-theirs]')
    trial.on('state', ({ state }) => (theirs.textContent = `speed: ${state.speed}`))
    let heard = 0
    trial.on('cmd', ({ type }) => (find(s.root, '[data-their-play]').textContent = `${type} × ${++heard}`))
    const step = (by: number) => trial.set({ speed: Math.min(9, Math.max(1, (trial.state().speed ?? 3) + by)) })
    onAct(s.root, 'faster', () => step(1))
    onAct(s.root, 'slower', () => step(-1))
    onAct(s.root, 'play', () => trial.send('play'))
    let speed = 3
    let plays = 0
    const runner = find(s.root, '.runner')
    return {
      bench,
      drawTrial: (value: number | undefined) => {
        speed = value ?? speed
        find(s.root, '[data-speed]').textContent = `drawTrial(${speed})`
      },
      play: () => {
        find(s.root, '[data-played]').textContent = `play() × ${++plays}`
        runner.animate([{ left: '0' }, { left: 'calc(100% - 16px)' }], { duration: 4500 / speed, fill: 'forwards' })
      },
    }
  },
  ready: (s, module) => {
    onAct(s.root, 'my-speed', () => (module.setSpeed as (speed: number) => void)(6))
    onAct(s.root, 'my-play', () => (module.start as () => void)())
  },
})
