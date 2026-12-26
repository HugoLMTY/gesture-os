import type { HandSource, SourceErrorCode } from 'gesture-os/hands'
declare const camera: HandSource
declare function showStatus(text: string): void
// ---8<---
const messages: Partial<Record<SourceErrorCode, string>> = {
  denied: 'Allow the camera in the browser settings.',
  insecure: 'The camera needs https or localhost.',
  busy: 'Another app is using the camera.',
}

camera.onStatus((status, error, code) => {
  showStatus(status === 'error' ? (code && messages[code]) ?? error ?? 'Camera unavailable' : status)
})
