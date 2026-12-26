// What the harnesses about several screens share: the look of the "other screen", buttons, and a BroadcastChannel of
// their own. Nothing here is part of an example.

/** The demo's own furniture. A harness adds its rules after these. */
export const KIT_CSS = `
.kit { display: flex; flex-direction: column; gap: 10px; height: 100%; min-width: 0; font-size: 13px; }
.kit-hint { margin: 0; font-size: 12px; color: var(--muted-foreground); }
.kit-cols { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; flex: 1; min-height: 0; }
@media (max-width: 460px) { .kit-cols { grid-template-columns: minmax(0, 1fr); grid-auto-rows: minmax(0, 1fr); } }
.kit-screen { display: flex; flex-direction: column; gap: 8px; min-width: 0; min-height: 0; overflow: auto; padding: 10px; border: 1px solid var(--border); border-radius: 12px; background: var(--card); overflow-wrap: anywhere; }
.kit-other { border-style: dashed; }
.kit-screen > strong { font-size: 12px; }
.kit-screen p, .kit-screen ul { margin: 0; }
.kit-screen ul { padding-left: 18px; }
.kit-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.kit-bar > button { min-height: 44px; min-width: 44px; padding: 0 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--foreground); font: inherit; cursor: pointer; }
.kit-bar > button[aria-pressed="true"] { background: var(--primary); border-color: var(--primary); color: var(--primary-foreground); }
.kit-bar > button:disabled { opacity: .45; cursor: default; }
.kit textarea, .kit input[type="text"] { box-sizing: border-box; width: 100%; min-width: 0; padding: 8px; border: 1px solid var(--border); border-radius: 8px; background: var(--card); color: var(--foreground); font: inherit; font-size: 16px; resize: none; }
.kit-ask { position: absolute; inset: 0; z-index: 30; display: grid; place-items: center; padding: 16px; background: rgb(0 0 0 / .35); }
.kit-ask > div { display: flex; flex-direction: column; gap: 12px; max-width: 320px; padding: 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--card); box-shadow: 0 8px 24px rgb(0 0 0 / .25); }
`

export const find = <T extends HTMLElement = HTMLElement>(root: HTMLElement, selector: string) => root.querySelector<T>(selector)!

/** Runs `act` on a press of the button marked `data-act="<name>"`. */
export function onAct(root: HTMLElement, name: string, act: (button: HTMLButtonElement) => void) {
  const button = find<HTMLButtonElement>(root, `[data-act="${name}"]`)
  button.addEventListener('click', () => act(button))
  return button
}

/** A new line in a list, the latest last, at most `keep` of them. */
export function addLine(list: HTMLElement, text: string, keep = 5) {
  const item = document.createElement('li')
  item.textContent = text
  list.append(item)
  while (list.children.length > keep) list.firstElementChild!.remove()
}

/**
 * A BroadcastChannel of this demo alone: the other frames of the page never meet it, while a second tab of the same
 * demo does, as the example says. Call it before the example runs.
 */
export function ownChannel(key: string) {
  const Real = window.BroadcastChannel
  if (!Real) return
  window.BroadcastChannel = class extends Real {
    constructor(name: string) {
      super(`gos-demo:${key}:${name}`)
    }
  }
}

/** A question over the frame. `close()` takes it away when something else answered it. */
export function questions(root: HTMLElement, yes: string, no: string) {
  let open: { box: HTMLElement; answer: (value: boolean) => void } | null = null
  const close = (value = false) => {
    if (!open) return
    open.box.remove()
    open.answer(value)
    open = null
  }
  const ask = (text: string) =>
    new Promise<boolean>((answer) => {
      close()
      const box = document.createElement('div')
      box.className = 'kit-ask'
      box.innerHTML = '<div role="dialog"><p></p><div class="kit-bar"><button type="button"></button><button type="button"></button></div></div>'
      box.querySelector('p')!.textContent = text
      const [accept, refuse] = box.querySelectorAll('button')
      accept!.textContent = yes
      refuse!.textContent = no
      accept!.addEventListener('click', () => close(true))
      refuse!.addEventListener('click', () => close(false))
      ;(root.querySelector('.kit') ?? root).append(box)
      open = { box, answer }
    })
  return { ask, close: () => close(false) }
}
