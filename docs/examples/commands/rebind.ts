import type { Bindings, BindingsLayer, Commands } from 'gesture-os'
declare const os: Commands
declare const list: HTMLElement
declare const problems: HTMLElement
declare let user: BindingsLayer
declare function merged(): Bindings
declare function saveBindings(next: BindingsLayer): void   // merges, applies and stores
// ---8<---
import { normalizeTrigger, checkBindings } from 'gesture-os'

function record(name: string) {
  const onKey = (ev: KeyboardEvent) => {
    ev.preventDefault()
    ev.stopPropagation()                                    // the app must not act on this key
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(ev.key)) return
    window.removeEventListener('keydown', onKey, true)

    const mods = [ev.ctrlKey && 'Ctrl', ev.metaKey && 'Meta', ev.altKey && 'Alt', ev.shiftKey && 'Shift']
    const trigger = normalizeTrigger(`key:${[...mods.filter(Boolean), ev.key].join('+')}`)
    if (!trigger) return
    const others = (merged()[name] ?? []).filter((b) => !b.trigger.startsWith('key:'))
    saveBindings({ ...user, [name]: [...others, trigger] })  // gestures and hands are kept
    draw()
  }
  window.addEventListener('keydown', onKey, true)
}

function reset(name: string) {
  const { [name]: _, ...rest } = user                        // back to the app's defaults
  saveBindings(rest)
  draw()
}

function draw() {
  list.replaceChildren(...os.describe().map((c) => {
    const row = document.createElement('li')
    const change = document.createElement('button')
    change.textContent = `${c.label ?? c.name}: ${c.triggers.join(', ') || 'not bound'}`
    change.onclick = () => record(c.name)
    const back = document.createElement('button')
    back.textContent = 'Reset'
    back.onclick = () => reset(c.name)
    row.append(change, back)
    return row
  }))
  problems.textContent = checkBindings(merged()).join('\n')  // e.g. one key bound to two names
}
draw()
