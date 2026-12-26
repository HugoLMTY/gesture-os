import type { Commands } from 'gesture-os'
declare const os: Commands
declare const view: { explode: number }
declare const undo: { push(entry: unknown): void }
declare const slider: HTMLInputElement
// ---8<---
// bindings: { "explode": [{ "trigger": "mouse:Alt+drag", "map": "y" },
//                         { "trigger": "key:E", "step": 0.25 },
//                         { "trigger": "key:Shift+E", "step": -0.25 }] }

os.value('explode', {
  range: [0, 1],
  get: () => view.explode,
  set: (v) => { view.explode = v },
  commit: (from, to) => undo.push({ explode: [from, to] }),   // once per finished change
  snap: [0, 0.5, 1],
})
os.watch('explode', (v) => { slider.value = String(v) })      // keeps the slider in step

// the slider writes through the same value
let grab: ReturnType<typeof os.grab> = null
slider.oninput = () => { grab ??= os.grab('explode', 'slider'); grab?.to(+slider.value) }
slider.onchange = () => { grab?.end(); grab = null }          // one commit for the whole drag
