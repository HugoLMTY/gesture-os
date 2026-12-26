import { createHands } from 'gesture-os/hands'
import { defineDemo } from '../define'
import { KIT_CSS, find, onAct } from '../handoff/lib/kit'
import { HAND_CSS, handHint, mouseHand, poseButtons } from './lib/mouse-hand'

export default defineDemo({
  height: 480,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${handHint(s)}</p>
      <div class="pad"><p data-log class="log"></p></div>
      ${poseButtons(s)}
      <div class="kit-bar">
        <button type="button" data-act="dialog" aria-pressed="false">${s.t('Dialog open', 'Dialogue ouvert')}</button>
        <button type="button" data-act="left">${s.t('Show a left fist', 'Montrer un poing gauche')}</button>
      </div>
    </div>`,
  css: `${KIT_CSS} ${HAND_CSS} .log { margin: 8px; white-space: pre-line; }`,
  ambient: (s) => {
    const hands = createHands()
    hands.use('wall')
    const hand = mouseHand(s, (f) => hands.push(f))
    const log = find(s.root, '[data-log]')
    const lines: string[] = []
    const write = (text: string) => {
      lines.push(text)
      log.textContent = lines.slice(-5).join('\n')
    }
    const dialog = { open: false, press: (x: number, y: number) => write(`dialog.press(${x.toFixed(2)}, ${y.toFixed(2)})`) }
    onAct(s.root, 'dialog', (button) => {
      dialog.open = !dialog.open
      button.setAttribute('aria-pressed', String(dialog.open))
    })
    // No hand for a moment first: the left one then comes in alone, and is the main hand.
    onAct(s.root, 'left', () => hand.play(2200, (u) => (u < 0.6 ? [] : [{ x: 0.3, y: 0.55, shape: 'fist', side: 'left' }])))
    // The example logs every trigger with console.info.
    console.info = (...parts: unknown[]) => write(`console.info: ${parts.slice(0, 2).join(' ')}`)
    return {
      hands,
      dialog,
      pressPage: (x: number, y: number) => write(`pressPage(${x.toFixed(2)}, ${y.toFixed(2)})`),
      lock: () => write('lock()'),
    }
  },
})
