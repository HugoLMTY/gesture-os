import type { Hands } from 'gesture-os/hands'
declare const hands: Hands
// ---8<---
import { createMediaPipeDetector, createMjpegSource } from 'gesture-os/hands'

// a stream from a Raspberry Pi (ustreamer) or an ESP32-CAM
const stream = createMjpegSource({ url: '/camera/stream', detector: createMediaPipeDetector(), maxFps: 15 })
hands.attach(stream)
void stream.start()
