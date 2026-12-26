// A hand with no camera: drawn frames (the library's own testing helper) that follow the pointer, as a camera's would.
import type { HandFrame } from 'gesture-os/hands'
import { drawnHand } from '../../../../../../docs/examples/testing/drawn-hand'
import type { DemoStage } from '../../define'

export type Shape = 'open' | 'fist' | 'pinch'
export interface Drawn { x: number; y: number; shape: Shape; side?: 'left' | 'right' }

/** One frame of drawn hands, `x` and `y` where the visitor sees them, in 0..1 of the frame. */
export const frame = (t: number, hands: Drawn[]): HandFrame => ({
  t,
  aspect: 1,
  mirror: true,
  hands: hands.map((h) => ({ points: drawnHand(1 - h.x, h.y, h.shape), handedness: h.side ?? 'right' })),
})

export const HAND_CSS = `
.pad { position: relative; flex: 1; min-height: 0; overflow: hidden; border: 1px dashed var(--border); border-radius: 12px; }
.drawn-hand { position: fixed; inset: 0; z-index: 20; width: 100%; height: 100%; pointer-events: none; }
body { touch-action: none; user-select: none; -webkit-user-select: none; }
`

export const handHint = (s: DemoStage) =>
  s.t(
    'The hand is drawn, no camera: it follows the pointer. Hold the button to pinch, the right button for a fist, or choose a pose below.',
    'La main est dessinée, sans caméra : elle suit le pointeur. Maintenez le bouton pour pincer, le bouton droit pour fermer le poing, ou choisissez une pose ci-dessous.',
  )

export const poseButtons = (s: DemoStage) => `
  <div class="kit-bar" data-poses>
    <button type="button" data-pose="open" aria-pressed="true">${s.t('Open hand', 'Main ouverte')}</button>
    <button type="button" data-pose="pinch" aria-pressed="false">${s.t('Pinch', 'Pincement')}</button>
    <button type="button" data-pose="fist" aria-pressed="false">${s.t('Fist', 'Poing')}</button>
  </div>`

/**
 * Sends a frame to `push` 20 times a second. `play(ms, at)` replaces the pointer's hand by a scripted one for `ms`:
 * `at(u)` gives its hands at `u` in 0..1.
 */
export function mouseHand(s: DemoStage, push: (frame: HandFrame) => void, options: { draw?: boolean } = {}) {
  let at: { x: number; y: number } | null = null
  let chosen: Shape = 'open'
  let held: Shape | null = null
  let script: { from: number; ms: number; hands: (u: number) => Drawn[] } | null = null

  const canvas = options.draw === false ? null : s.root.ownerDocument.body.appendChild(document.createElement('canvas'))
  canvas?.setAttribute('class', 'drawn-hand')
  canvas?.setAttribute('aria-hidden', 'true')

  const move = (e: PointerEvent) => {
    if ((e.target as Element).closest?.('button, input')) return
    at = { x: e.clientX / innerWidth, y: e.clientY / innerHeight }
  }
  addEventListener('pointermove', move)
  addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('button, input')) return
    move(e)
    held = e.button === 2 ? 'fist' : chosen === 'open' ? 'pinch' : chosen
  })
  addEventListener('pointerup', () => (held = null))
  addEventListener('pointercancel', () => (held = null))
  addEventListener('contextmenu', (e) => e.preventDefault())
  // A mouse that leaves the frame takes the hand with it; a finger lifted leaves it where it was.
  document.documentElement.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') at = null
  })
  for (const button of s.root.querySelectorAll<HTMLButtonElement>('[data-pose]')) {
    button.addEventListener('click', () => {
      chosen = button.dataset.pose as Shape
      for (const other of s.root.querySelectorAll('[data-pose]')) other.setAttribute('aria-pressed', String(other === button))
      at ??= { x: 0.5, y: 0.5 }
    })
  }

  const paint = (hands: Drawn[]) => {
    if (!canvas) return
    canvas.width = innerWidth
    canvas.height = innerHeight
    const pen = canvas.getContext('2d')!
    pen.fillStyle = getComputedStyle(document.body).getPropertyValue('--foreground')
    pen.globalAlpha = 0.45
    const scale = Math.min(innerWidth, innerHeight)
    for (const h of hands) {
      for (const p of drawnHand(0, 0, h.shape)) {
        pen.beginPath()
        pen.arc(h.x * innerWidth - p.x * scale, h.y * innerHeight + p.y * scale, 3, 0, 7)
        pen.fill()
      }
    }
  }

  setInterval(() => {
    const now = performance.now()
    let hands: Drawn[] = at ? [{ ...at, shape: held ?? chosen }] : []
    if (script) {
      const u = (now - script.from) / script.ms
      if (u >= 1) script = null
      else hands = script.hands(u)
    }
    paint(hands)
    push(frame(now, hands))
  }, 50)

  return {
    play(ms: number, hands: (u: number) => Drawn[]) {
      script = { from: performance.now(), ms, hands }
    },
  }
}
