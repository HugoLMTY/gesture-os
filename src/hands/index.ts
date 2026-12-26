// gesture-os/hands: hand tracking without a display. A common frame format, interchangeable sources (device camera, MJPEG
// stream, points received from the network), one pose classifier, two ported recognizers (Teardown's view, HomeSku's wall),
// roles for the dominant hand, and events with the same `on()` semantics as the rest of GestureOS.
// No DOM access at import time; MediaPipe (`@mediapipe/tasks-vision`) is an optional peer, loaded at first use.
export * from './types.ts'
export * from './config.ts'
export * from './classify.ts'
export * from './frame.ts'
export * from './sample.ts'
export * from './phone.ts'
export * from './roles.ts'
export * from './bus.ts'
export * from './events.ts'
export * from './wall.ts'
export * from './view.ts'
export * from './hands.ts'
export * from './source.ts'
export * from './mediapipe.ts'
export * from './camera.ts'
export * from './mjpeg.ts'
export * from './bind.ts'
