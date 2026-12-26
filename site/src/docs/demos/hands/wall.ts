import { createHands } from 'gesture-os/hands'
import { defineDemo } from '../define'
import { KIT_CSS, find, onAct } from '../handoff/lib/kit'
import { HAND_CSS, handHint, mouseHand, poseButtons } from './lib/mouse-hand'

const PAGES = 4

export default defineDemo({
  height: 520,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${handHint(s)} ${s.t('Drag a fist sideways for pages, up or down for the volume.', 'Glissez le poing de côté pour les pages, vers le haut ou le bas pour le volume.')}</p>
      <div class="pad"><div class="track">${Array.from({ length: PAGES }, (_, i) => `<div>${i + 1}</div>`).join('')}</div></div>
      <p data-log></p>
      ${poseButtons(s)}
      <div class="kit-bar"><button type="button" data-act="game" aria-pressed="false">${s.t('A game is open', 'Un jeu est ouvert')}</button></div>
    </div>`,
  css: `${KIT_CSS} ${HAND_CSS}
    .track { display: flex; height: 100%; transition: translate .25s; }
    .track div { flex: none; width: 100%; display: grid; place-items: center; font-size: 56px; font-weight: 700; }
    .track[data-following] { transition: none; }
    [data-log] { margin: 0; min-height: 1.5em; }
  `,
  ambient: (s) => {
    const hands = createHands()
    mouseHand(s, (f) => hands.push(f))
    const el = find(s.root, '.track')
    const log = find(s.root, '[data-log]')
    let page = 0
    let loud = 5
    const show = (pages: number) => (el.style.translate = `${(pages - page) * 100}% 0`)
    const track = {
      follow: (pages: number) => {
        el.toggleAttribute('data-following', true)
        show(pages)
      },
      settle: () => {
        el.removeAttribute('data-following')
        show(0)
      },
      go: (step: 1 | -1) => {
        page = Math.min(PAGES - 1, Math.max(0, page + step))
        el.removeAttribute('data-following')
        show(0)
        log.textContent = `track.go(${step}): ${s.t('page', 'page')} ${page + 1}`
      },
    }
    const game = { open: false }
    onAct(s.root, 'game', (button) => {
      game.open = !game.open
      button.setAttribute('aria-pressed', String(game.open))
    })
    return {
      hands,
      track,
      game,
      volume: (steps: number) => {
        loud = Math.min(10, Math.max(0, loud + steps))
        log.textContent = `volume(${steps}): ${loud} / 10`
      },
      openMenu: (x: number, y: number) => (log.textContent = `openMenu(${x.toFixed(2)}, ${y.toFixed(2)})`),
    }
  },
})
