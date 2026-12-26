import { attach, createGestures } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 340,
  html: (s) => `
    <p class="hint">${s.t('Tap the wire, a part, or a part where the wire crosses it (the wire wins). Alt + click a part to duplicate it.', 'Touchez le fil, une pièce, ou une pièce là où le fil la croise (le fil l’emporte). Alt + clic sur une pièce pour la dupliquer.')}</p>
    <div id="board">
      <div class="part" style="left: 12%">R1</div>
      <div class="part" style="left: 62%">C1</div>
      <div class="wire" data-wire="W1"></div>
    </div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; }
    #board { position: relative; flex: 1; overflow: hidden; border: 1px dashed var(--border); border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; cursor: pointer; }
    .part { position: absolute; top: 25%; display: grid; justify-items: center; align-content: start; padding-top: 8px; width: 24%; height: 50%; border: 2px solid var(--border); border-radius: 12px; background: var(--card); }
    .part[data-selected] { border-color: var(--primary); background: var(--primary); color: var(--primary-foreground); }
    .wire { position: absolute; left: 5%; right: 5%; top: calc(50% - 3px); height: 6px; border-radius: 3px; background: var(--muted-foreground); pointer-events: none; }
    .wire[data-selected] { background: var(--primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary) 40%, transparent); }
  `,
  ambient: (s) => {
    const board = s.root.querySelector<HTMLElement>('#board')!
    const gestures = createGestures()
    attach(board, gestures)
    const wire = board.querySelector<HTMLElement>('.wire')!
    const parts = () => [...board.querySelectorAll<HTMLElement>('.part')]
    const inside = (el: Element, x: number, y: number, margin = 0) => {
      const box = el.getBoundingClientRect()
      return x >= box.left - margin && x <= box.right + margin && y >= box.top - margin && y <= box.bottom + margin
    }
    const wireAt = (x: number, y: number) => (inside(wire, x, y, 10) ? wire.dataset.wire! : null)
    const pickWire = (id: string) => {
      wire.toggleAttribute('data-selected', true)
      for (const part of parts()) part.removeAttribute('data-selected')
      s.say(`pickWire(${id})`)
    }
    const selectPart = (x: number, y: number, add: boolean) => {
      const hit = parts().reverse().find((part) => inside(part, x, y))
      wire.removeAttribute('data-selected')
      if (!add) for (const part of parts()) part.removeAttribute('data-selected')
      hit?.toggleAttribute('data-selected', true)
      s.say(hit ? `selectPart(${hit.textContent}, add: ${add})` : 'selectPart: nothing')
    }
    const duplicate = (x: number, y: number) => {
      const hit = parts().reverse().find((part) => inside(part, x, y))
      if (!hit) return s.say('duplicate: nothing')
      const copy = hit.cloneNode(true) as HTMLElement
      copy.style.top = '8%'
      copy.textContent = `${hit.textContent}′`
      board.insertBefore(copy, wire)
      s.say(`duplicate(${hit.textContent})`)
    }
    return { gestures, wireAt, pickWire, selectPart, duplicate }
  },
})
