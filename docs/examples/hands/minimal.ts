declare const startButton: HTMLButtonElement
declare function changePage(step: 1 | -1): void
declare function pressAt(x: number, y: number): void
// ---8<---
import { createCameraSource, createHands, createMediaPipeDetector } from 'gesture-os/hands'

const hands = createHands()
hands.use('wall')                                             // no gesture recognizer is on by default

hands.on('hand:flick', (e) => { changePage(e.detail.page === 'next' ? 1 : -1); return true })
hands.on('hand:pinch', (e) => { pressAt(e.x, e.y); return true })      // 0..1, mirrored for the user

const camera = createCameraSource({ detector: createMediaPipeDetector() })   // nothing is loaded yet
hands.attach(camera)
startButton.addEventListener('click', () => { void camera.start() })         // module, WASM and model load here
