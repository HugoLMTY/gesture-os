import { createHands } from 'gesture-os/hands'
import { defineDemo } from '../define'
import { KIT_CSS, find } from '../handoff/lib/kit'
import { HAND_CSS, handHint, mouseHand, poseButtons } from './lib/mouse-hand'

export default defineDemo({
  height: 420,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${handHint(s)} ${s.t('Here a fist runs the example’s “menu” command.', 'Ici, un poing lance la commande « menu » de l’exemple.')}</p>
      <div class="pad"><p data-log></p></div>
      ${poseButtons(s)}
    </div>`,
  css: `${KIT_CSS} ${HAND_CSS} [data-log] { margin: 8px; }`,
  ambient: (s) => {
    const hands = createHands()
    hands.use('wall')
    mouseHand(s, (f) => hands.push(f))
    const log = find(s.root, '[data-log]')
    let count = 0
    console.info = (...parts: unknown[]) => (log.textContent = `console.info: ${parts.join(' ')} × ${++count}`)
    return { hands }
  },
})
