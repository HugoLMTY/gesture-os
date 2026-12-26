import type { PointerField } from 'gesture-os'
declare const field: PointerField<string>
declare function claim(seat: string, actor: string): void
// ---8<---
import { createCommands } from 'gesture-os'

// each actor has a Gestures instance of its own: give it to a command layer
const commands = new Map<string, ReturnType<typeof createCommands>>()

export function watch(actor: string) {
  if (commands.has(actor)) return
  field.move(actor, 0, 0)                              // makes the actor's instance
  const os = createCommands({
    gestures: field.gesturesOf(actor)!,
    bindings: { 'seat.claim': [{ trigger: 'mouse:hold' }] },
  })
  os.command('seat.claim', (e) => claim('front', e.actor!))    // who held
  commands.set(actor, os)
}

export function unwatch(actor: string) {
  commands.get(actor)?.destroy()
  commands.delete(actor)
  field.remove(actor)
}
