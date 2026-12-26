import { createHands } from 'gesture-os/hands'
import { defineDemo } from '../define'
import { KIT_CSS, find, onAct } from '../handoff/lib/kit'
import { HAND_CSS, mouseHand, type Drawn } from './lib/mouse-hand'

const two = (gap: number, shape: 'pinch' | 'open', tilt = 0): Drawn[] => [
  { x: 0.5 + gap, y: 0.5 + tilt, shape },
  { x: 0.5 - gap, y: 0.5 - tilt, shape, side: 'left' },
]

export default defineDemo({
  height: 480,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t(
        'The hands are drawn, no camera. Hold the pointer down to pinch, then drag to rotate. The buttons play the two-hand gestures.',
        'Les mains sont dessinées, sans caméra. Maintenez le pointeur pour pincer, puis glissez pour tourner. Les boutons jouent les gestes à deux mains.',
      )}</p>
      <div class="pad"><div class="model"><i></i><i></i><i></i><i></i></div></div>
      <p data-log></p>
      <div class="kit-bar">
        <button type="button" data-act="grab">${s.t('Two pinches', 'Deux pincements')}</button>
        <button type="button" data-act="spread">${s.t('Spread two hands', 'Écarter les mains')}</button>
        <button type="button" data-act="still">${s.t('Two hands held still', 'Deux mains immobiles')}</button>
      </div>
    </div>`,
  css: `${KIT_CSS} ${HAND_CSS}
    .model { position: absolute; left: 50%; top: 50%; --gap: 0px; }
    .model i { position: absolute; width: 40px; height: 40px; margin: -20px; border-radius: 6px; background: var(--primary); }
    .model i:nth-child(1) { translate: calc(-22px - var(--gap)) calc(-22px - var(--gap)); }
    .model i:nth-child(2) { translate: calc(22px + var(--gap)) calc(-22px - var(--gap)); opacity: .75; }
    .model i:nth-child(3) { translate: calc(-22px - var(--gap)) calc(22px + var(--gap)); opacity: .55; }
    .model i:nth-child(4) { translate: calc(22px + var(--gap)) calc(22px + var(--gap)); opacity: .35; }
    [data-log] { margin: 0; min-height: 1.5em; }
  `,
  ambient: (s) => {
    const hands = createHands()
    const hand = mouseHand(s, (f) => hands.push(f))
    onAct(s.root, 'grab', () => hand.play(2000, (u) => two(0.15 + 0.2 * Math.max(0, u - 0.3), 'pinch', 0.15 * Math.max(0, u - 0.3))))
    onAct(s.root, 'spread', () => hand.play(2000, (u) => two(0.12 + 0.3 * Math.max(0, u - 0.3), 'open')))
    onAct(s.root, 'still', () => hand.play(2500, () => two(0.2, 'open')))
    const model = find(s.root, '.model')
    const log = find(s.root, '[data-log]')
    let angle = 0
    let size = 1
    let gap = 0
    const draw = (text: string) => {
      model.style.rotate = `${angle}deg`
      model.style.scale = String(size)
      model.style.setProperty('--gap', `${gap}px`)
      log.textContent = text
    }
    // A grab gives its scale and turn since its start: they are kept from the size and angle it started with.
    let base: { size: number; angle: number } | null = null
    let last = 0
    const scene = {
      rotate: (dx: number, dy: number) => {
        angle += (dx + dy) * 180
        draw(`scene.rotate(${dx.toFixed(2)}, ${dy.toFixed(2)})`)
      },
      zoom: (scale: number, turn: number) => {
        if (!base || performance.now() - last > 400) base = { size, angle }
        last = performance.now()
        // `scale` is what a camera's distance is multiplied by: hands moving apart give less than 1.
        size = Math.min(3, Math.max(0.4, base.size / scale))
        angle = base.angle + (turn * 180) / Math.PI
        draw(`scene.zoom(${scale.toFixed(2)}, ${turn.toFixed(2)})`)
      },
      explode: (ds: number) => {
        gap = Math.min(60, Math.max(0, gap + ds * 120))
        draw(`scene.explode(${ds.toFixed(2)})`)
      },
      recenter: () => {
        angle = 0
        size = 1
        gap = 0
        draw('scene.recenter()')
      },
    }
    return { hands, scene }
  },
})
