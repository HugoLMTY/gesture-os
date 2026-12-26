declare const startButton: HTMLButtonElement
declare function nextPage(dir: 1 | -1): void
declare function press(x: number, y: number): void
declare function toggleLights(): void
// ---8<---
// npm install gesture-os @mediapipe/tasks-vision
import { createHands, createCameraSource, createMediaPipeDetector } from 'gesture-os/hands'

const hands = createHands()
hands.use('wall')                                       // a ready set of gestures: fist, pinch, thumb, V

hands.on('hand:flick', (e) => { nextPage(e.detail.page === 'next' ? 1 : -1); return true })
hands.on('hand:pinch', (e) => { press(e.x, e.y); return true })
hands.on('hand:thumbupHold', () => { toggleLights(); return true })

const camera = createCameraSource({ detector: createMediaPipeDetector() })
hands.attach(camera)
startButton.onclick = () => camera.start()              // the camera starts on an action of the person
