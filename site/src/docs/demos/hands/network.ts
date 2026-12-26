import { createHands } from 'gesture-os/hands'
import { defineDemo } from '../define'
import { KIT_CSS, find } from '../handoff/lib/kit'
import { HAND_CSS, handHint, mouseHand, poseButtons } from './lib/mouse-hand'

export default defineDemo({
  height: 420,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${handHint(s)} ${s.t('Here each frame travels as a message of a simulated socket.', 'Ici, chaque image voyage comme un message d’un socket simulé.')}</p>
      <div class="pad"><p data-log class="log"></p></div>
      ${poseButtons(s)}
    </div>`,
  css: `${KIT_CSS} ${HAND_CSS} .log { margin: 8px; white-space: pre-line; }`,
  ambient: (s) => {
    const hands = createHands()
    hands.use('wall')
    const log = find(s.root, '[data-log]')
    const lines: string[] = []
    hands.on('*', (e) => {
      if (e.phase === 'move') return
      lines.push(`${e.trigger}${e.phase ? ` (${e.phase})` : ''}`)
      log.textContent = lines.slice(-5).join('\n')
    })
    const socket = { onmessage: null as ((message: { data: string }) => void) | null }
    mouseHand(s, (f) => socket.onmessage?.({ data: JSON.stringify(f) }))
    return { hands, socket }
  },
})
