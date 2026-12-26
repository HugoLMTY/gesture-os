import { createHands, createNetworkSource, type Hands, type HandSource } from 'gesture-os/hands'
import { defineDemo, type DemoStage } from '../define'
import { KIT_CSS, find } from '../handoff/lib/kit'
import { HAND_CSS, handHint, mouseHand, poseButtons } from './lib/mouse-hand'

/** The library fed with drawn frames, through a source that stands for the camera. */
function drawn(s: DemoStage, draw: boolean): { hands: Hands; camera: HandSource } {
  const hands = createHands()
  hands.use('wall')
  const camera = createNetworkSource()
  void camera.start()
  // Attached first, so the hands are read before the example's own onFrame runs.
  hands.attach(camera)
  mouseHand(s, (f) => camera.push(f), { draw })
  return { hands, camera }
}

const markup = (s: DemoStage, view: string) => `
  <div class="kit">
    <p class="kit-hint">${handHint(s)}</p>
    ${view}
    ${poseButtons(s)}
  </div>`

const props: Record<string, unknown> = {}

export default defineDemo({
  height: 440,
  html: (s) => markup(s, `
    <div class="pad"></div>
    <div class="mark" hidden></div>
    <div class="meter"><span class="ring"></span>${s.t('hold', 'maintien')}</div>`),
  css: `${KIT_CSS} ${HAND_CSS}
    .mark { position: fixed; left: 0; top: 0; z-index: 25; width: 24px; height: 24px; margin: -12px 0 0 -12px; border: 3px solid var(--primary); border-radius: 50%; pointer-events: none; }
    .mark[data-pinched] { background: var(--primary); }
    .meter { display: flex; align-items: center; gap: 8px; }
    .ring { width: 28px; height: 28px; border-radius: 50%; background: conic-gradient(var(--primary) calc(var(--progress, 0) * 1turn), var(--muted) 0); }
  `,
  ambient: (s) => {
    const { hands, camera } = drawn(s, false)
    return { hands, camera, mark: find(s.root, '.mark'), ring: find(s.root, '.ring') }
  },
  mastok: {
    height: 520,
    html: (s) => markup(s, '<div class="pad" data-demo-mount></div>'),
    ambient: (s) => {
      Object.assign(props, drawn(s, true))
      return {}
    },
    props,
  },
})
