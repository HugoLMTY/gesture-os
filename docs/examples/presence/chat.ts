import type { Presence } from 'gesture-os/presence'
declare const presence: Presence
declare const input: HTMLInputElement
declare function drawBubble(id: string, text: string | null): void
// ---8<---
import { createCursorChat } from 'gesture-os/presence'

const chat = createCursorChat({ presence })                  // maxLength 140, holdMs 5000

input.oninput = () => chat.type(input.value)                  // the others see it while it is typed
input.onkeydown = (e) => {
  if (e.key === 'Enter') chat.send()
  if (e.key === 'Escape') chat.clear()
}
chat.on('message', ({ id, message }) => drawBubble(id, message?.text ?? null))   // null: it went
