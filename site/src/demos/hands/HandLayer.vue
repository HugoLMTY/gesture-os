<!--
  The camera and the hand, loaded on the first click only. What comes from where:
  - gesture-os/hands reads the camera and the poses (its `wall` recognizer says when a pinch holds and when it was quick);
  - a held pinch is the button of a gesture-os virtual pointer, which drives the same Gestures instance as the windows:
    they are dragged and resized by the very code a mouse uses;
  - a quick pinch clicks the control under the hand;
  - mastok's MHandsHud draws what the tracker sees.
  No picture leaves this component: frames go to the detector, only the 21 points of a hand come out.
-->
<template>
  <MHandsHud class="hud" :hands="hands" :show-source="false" holds-off :unit="10" />
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { createVirtualPointer, type Gestures } from 'gesture-os'
import {
  createCameraSource,
  createHands,
  createMediaPipeDetector,
  oneEuro,
  resolveHandsConfig,
  type HandFrame,
  type SourceErrorCode,
} from 'gesture-os/hands'
import { MHandsHud } from 'mastok/hands'

export type HandSeen = 'none' | 'seen' | 'pinch'

const props = defineProps<{
  gestures: Gestures
  /** The demo: the hand acts inside it only. */
  area: HTMLElement
  /** Brings the window holding this element to the front, as a press of the mouse does. */
  raise: (target: Element) => void
}>()
const emit = defineEmits<{ live: []; error: [code: SourceErrorCode | '']; seen: [seen: HandSeen]; leave: [] }>()

// The whole demo is reached without going to the edges of the camera picture, where a hand is cut.
const REACH = 1.35

const file = (path: string) => new URL(`${import.meta.env.BASE_URL}mediapipe/${path}`, location.href).href
const config = resolveHandsConfig({ hands: { mediapipe: { modelUrl: file('hand_landmarker.task'), wasmUrl: file('wasm') } } })
const hands = createHands({ config: () => config })
hands.use('wall', { roles: ['hand'], context: () => ({ fist: false, pinchDrags: false }) })

let paused = false
let gone = false
const streams: MediaStream[] = []
const stopTracks = () => streams.forEach((s) => s.getTracks().forEach((track) => track.stop()))

const mediapipe = createMediaPipeDetector({ settings: config.mediapipe, load: () => import('@mediapipe/tasks-vision') })
const camera = createCameraSource({
  async detector() {
    await mediapipe.ready()
    if (gone) mediapipe.close?.()
    return { detect: (image, t) => (paused ? [] : mediapipe.detect(image, t)) }
  },
  maxFps: 30,
  env: {
    // Kept here so leaving releases the camera at once, even while the model still loads.
    async getUserMedia(constraints) {
      const stream = await navigator.mediaDevices.getUserMedia(constraints as MediaStreamConstraints)
      if (gone) stream.getTracks().forEach((track) => track.stop())
      else streams.push(stream)
      return stream
    },
  },
})

// ---- the pointer under the hand
const at = (x: number, y: number) => {
  const target = document.elementFromPoint(x, y)
  return target && props.area.contains(target) ? target : null
}
const clamp = (v: number) => Math.min(1, Math.max(0, v))
function point(x: number, y: number) {
  const box = props.area.getBoundingClientRect()
  return { x: box.left + clamp(x) * box.width, y: box.top + clamp(y) * box.height }
}
// A resize grip is a button too, but it is pulled, not pressed.
const controlAt = (target: Element | null) => target?.closest<HTMLElement>('button:not(.m-resize), input, label, a[href]') ?? null

const pointer = createVirtualPointer(props.gestures, { kind: 'pen', targetAt: at })
const smoothX = oneEuro(1.5, 0.01)
const smoothY = oneEuro(1.5, 0.01)
let pinching = false

function release() {
  pinching = false
  pointer.up()
}

function drive(t: number) {
  const state = hands.wall('hand')
  if (!state?.pinched) {
    if (pinching) release()
    return
  }
  const raw = point(state.x, state.y)
  if (!pinching) {
    smoothX.reset()
    smoothY.reset()
  }
  const x = smoothX.next(raw.x, t)
  const y = smoothY.next(raw.y, t)
  pointer.move(x, y)
  if (pinching) return
  pinching = true
  const target = at(x, y)
  // On a control the pinch is a press (below), never the start of a drag of its window.
  if (!target || controlAt(target)) return
  props.raise(target)
  pointer.down()
}

hands.on('hand:pinch', (event) => {
  const { x, y } = point(event.x!, event.y!)
  const control = controlAt(at(x, y))
  if (!control || control.matches(':disabled')) return false
  control.click()
  return true
})

let seen: HandSeen = 'none'
function say(next: HandSeen) {
  if (next !== seen) emit('seen', (seen = next))
}
function push(frame: HandFrame) {
  // Stretched about the middle of the picture: the HUD, the presses and the drags then agree on where the hand is.
  const stretch = (v: number) => 0.5 + (v - 0.5) * REACH
  hands.push({
    ...frame,
    hands: frame.hands.map((hand) => ({ ...hand, points: hand.points.map((p) => ({ ...p, x: stretch(p.x), y: stretch(p.y) })) })),
  })
  drive(frame.t)
  say(hands.wall('hand')?.pinched ? 'pinch' : hands.pose('hand') ? 'seen' : 'none')
}

/** Development only: frames from the console take the camera's place for a second. */
let drawnUntil = 0
camera.onFrame((frame) => {
  if (!paused && performance.now() >= drawnUntil) push(frame)
})
camera.onStatus((status, error, code) => {
  if (status === 'live') emit('live')
  if (status === 'error') {
    console.warn(error)
    emit('error', code)
  }
})

// ---- only while the demo is looked at
let onScreen = true
function watchPause() {
  const next = !onScreen || document.hidden
  if (next === paused) return
  paused = next
  if (!paused) return
  release()
  hands.cancel()
  say('none')
}
const observer = new IntersectionObserver((entries) => {
  onScreen = entries.at(-1)!.isIntersecting
  watchPause()
})
const leave = () => emit('leave')

onMounted(() => {
  observer.observe(props.area)
  document.addEventListener('visibilitychange', watchPause)
  addEventListener('pagehide', leave)
  void camera.start()
  if (import.meta.env.DEV) {
    ;(window as unknown as Record<string, unknown>).__siteHand = async (hand: import('./devHand').DrawnHand | null) => {
      const { drawnFrame } = await import('./devHand')
      if (gone || paused) return
      drawnUntil = performance.now() + 1000
      push(drawnFrame(performance.now(), hand))
    }
  }
})

onBeforeUnmount(() => {
  gone = true
  camera.stop()
  stopTracks()
  release()
  hands.destroy()
  if (mediapipe.loaded) mediapipe.close?.()
  observer.disconnect()
  document.removeEventListener('visibilitychange', watchPause)
  removeEventListener('pagehide', leave)
  if (import.meta.env.DEV) delete (window as unknown as Record<string, unknown>).__siteHand
})
</script>

<style scoped>
.hud {
  z-index: 10000;
}
</style>
