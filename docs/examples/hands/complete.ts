declare const startButton: HTMLButtonElement
declare const statusLine: HTMLElement
declare const sideSelect: HTMLSelectElement
declare function changePage(step: 1 | -1): void
declare function pressAt(x: number, y: number): void
// ---8<---
import { createCommands } from 'gesture-os'
import { bindHands, createCameraSource, createHands, createMediaPipeDetector, resolveHandsConfig } from 'gesture-os/hands'

const STORE = 'app.hands.v1'
const saved = (): unknown => {
  try { return JSON.parse(localStorage.getItem(STORE) ?? '{}') } catch { return {} }
}
const config = resolveHandsConfig(saved())
const hands = createHands({ config })
hands.use('wall')

// pages and presses are the app's own gestures; everything named is a command
hands.on('hand:flick', (e) => { changePage(e.detail.page === 'next' ? 1 : -1); return true })
hands.on('hand:pinch', (e) => { pressAt(e.x, e.y); return true })
const os = createCommands({ bindings: { lights: ['hand:thumbupHold', 'key:L'], play: ['hand:victoryHold', 'key:Space'] } })
let lights = false
os.command('lights', () => { lights = !lights; return true })
os.command('play', () => { console.info('play / pause'); return true })
const unbind = bindHands(hands, os)

const camera = createCameraSource({ detector: createMediaPipeDetector({ settings: config.mediapipe }), maxFps: 15 })
const detach = hands.attach(camera)
camera.onStatus((status, _error, code) => { statusLine.textContent = code ?? status })
startButton.addEventListener('click', () => { void camera.start() })

sideSelect.value = config.dominant
sideSelect.addEventListener('change', () => {
  hands.dominant = sideSelect.value === 'left' || sideSelect.value === 'right' ? sideSelect.value : 'auto'
  localStorage.setItem(STORE, JSON.stringify({ hands: { dominant: hands.dominant } }))
})

export function dispose(): void {
  camera.stop(); detach(); unbind(); hands.destroy()
}
