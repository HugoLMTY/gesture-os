import { createHands } from 'gesture-os/hands'
import { defineDemo } from '../define'
import { KIT_CSS, find, onAct } from '../handoff/lib/kit'
import { HAND_CSS, frame, mouseHand } from './lib/mouse-hand'

export default defineDemo({
  height: 420,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t(
        'Both hands are drawn, no camera. The right hand is open before the example starts, so it can read its pose once; the button closes the left one.',
        'Les deux mains sont dessinées, sans caméra. La droite est ouverte avant le démarrage de l’exemple, qui peut ainsi lire sa pose une fois ; le bouton ferme la gauche.',
      )}</p>
      <p data-pose></p>
      <div class="pad"><p data-lights></p></div>
      <div class="kit-bar"><button type="button" data-act="left">${s.t('Close the other hand', 'Fermer l’autre main')}</button></div>
    </div>`,
  css: `${KIT_CSS} ${HAND_CSS} [data-lights] { margin: 8px; }`,
  ambient: (s) => {
    const hands = createHands()
    hands.use('wall')
    // Half a second of an open right hand, already behind us when the example runs.
    const now = performance.now()
    for (let t = 500; t >= 0; t -= 50) hands.push(frame(now - t, [{ x: 0.65, y: 0.55, shape: 'open' }]))
    const hand = mouseHand(s, (f) => hands.push(f))
    const main = { x: 0.65, y: 0.55, shape: 'open' as const }
    onAct(s.root, 'left', () => hand.play(1200, () => [main, { x: 0.3, y: 0.55, shape: 'fist', side: 'left' }]))
    let count = 0
    const lights = find(s.root, '[data-lights]')
    return {
      hands,
      lightsOff: () => (lights.textContent = `lightsOff() × ${++count}`),
      show: (text: string) => (find(s.root, '[data-pose]').textContent = `show: ${text}`),
    }
  },
})
