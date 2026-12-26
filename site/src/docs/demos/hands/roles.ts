import { createHands, type HandFrame, type HandSource } from 'gesture-os/hands'
import { defineDemo } from '../define'
import { KIT_CSS, find, onAct } from '../handoff/lib/kit'
import { HAND_CSS, frame, mouseHand } from './lib/mouse-hand'

export default defineDemo({
  height: 420,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t(
        'Both hands are drawn, no camera. The right hand follows the pointer (hold to pinch, right button for a fist); the button closes the left one.',
        'Les deux mains sont dessinées, sans caméra. La droite suit le pointeur (maintenir pour pincer, bouton droit pour le poing) ; le bouton ferme la gauche.',
      )}</p>
      <p data-pose></p>
      <div class="pad"><p data-lights></p></div>
      <div class="kit-bar"><button type="button" data-act="left">${s.t('Close the other hand', 'Fermer l’autre main')}</button></div>
    </div>`,
  css: `${KIT_CSS} ${HAND_CSS} [data-lights] { margin: 8px; }`,
  ambient: (s) => {
    const hands = createHands()
    hands.use('wall')
    // The drawn hands stand in for the camera: the example attaches this source and reads the pose at each frame.
    const listeners = new Set<(f: HandFrame) => void>()
    const camera: HandSource = {
      kind: 'drawn',
      status: 'live',
      error: '',
      start: async () => {},
      stop: () => {},
      onFrame: (fn) => (listeners.add(fn), () => void listeners.delete(fn)),
      onStatus: () => () => {},
    }
    const hand = mouseHand(s, (f) => listeners.forEach((fn) => fn(f)))
    const main = { x: 0.65, y: 0.55, shape: 'open' as const }
    onAct(s.root, 'left', () => hand.play(1200, () => [main, { x: 0.3, y: 0.55, shape: 'fist', side: 'left' }]))
    let count = 0
    const lights = find(s.root, '[data-lights]')
    return {
      hands,
      camera,
      lightsOff: () => (lights.textContent = `lightsOff() × ${++count}`),
      show: (text: string) => (find(s.root, '[data-pose]').textContent = `show: ${text}`),
    }
  },
})
