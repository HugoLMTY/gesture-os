import { createHands, createNetworkSource, type Hands, type HandSource } from 'gesture-os/hands'
import { defineDemo, type DemoStage } from '../define'
import { KIT_CSS, find } from '../handoff/lib/kit'
import { HAND_CSS, handHint, mouseHand, poseButtons } from './lib/mouse-hand'

function drawn(s: DemoStage): { hands: Hands; camera: HandSource } {
  const hands = createHands()
  hands.use('wall')
  const camera = createNetworkSource()
  void camera.start()
  hands.attach(camera)
  mouseHand(s, (f) => camera.push(f), { draw: false })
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
  html: (s) => markup(s, '<div class="pad"><canvas data-preview width="320" height="240"></canvas></div>'),
  css: `${KIT_CSS} ${HAND_CSS} canvas[data-preview] { display: block; width: 100%; height: 100%; object-fit: contain; }`,
  ambient: (s) => {
    const { camera } = drawn(s)
    const canvas = find<HTMLCanvasElement>(s.root, '[data-preview]')
    return { camera, canvas }
  },
  mastok: {
    height: 640,
    html: (s) => markup(s, '<div data-demo-mount></div>'),
    css: '[data-demo-mount] { flex: none; border: 1px solid var(--border); border-radius: 12px; overflow: hidden; }',
    ambient: (s) => {
      Object.assign(props, drawn(s))
      return {}
    },
    props,
  },
})
