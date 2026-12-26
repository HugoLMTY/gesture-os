import { defineDemo } from '../define'

export default defineDemo({
  height: 400,
  html: (s) => `
    <p class="hint">${s.t('Tap an item (Ctrl toggles), drag one to move it, drag from the background for a rectangle. Escape cancels.', 'Touchez un élément (Ctrl bascule), faites-le glisser pour le déplacer, partez du fond pour un rectangle. Échap annule.')}</p>
    <div id="board">
      <div data-id="1" style="left: 8%; top: 12%">1</div>
      <div data-id="2" style="left: 42%; top: 8%">2</div>
      <div data-id="3" style="left: 70%; top: 34%">3</div>
      <div data-id="4" style="left: 22%; top: 60%">4</div>
      <div data-id="5" style="left: 56%; top: 66%">5</div>
    </div>`,
  // The marquee's rules are those of the example's CSS comment.
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; }
    #board { position: relative; flex: 1; min-height: 0; overflow: hidden; border: 1px dashed var(--border); border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    [data-id] { position: absolute; display: grid; place-items: center; width: 22%; height: 22%; border: 2px solid var(--border); border-radius: 10px; background: var(--card); cursor: grab; }
    [data-selected] { outline: 2px solid var(--primary) }
    .marquee { position: fixed; pointer-events: none; border: 1px solid var(--primary); background: color-mix(in srgb, var(--primary) 12%, transparent) }
    .marquee[data-crossing='true'] { border-style: dashed }
    .marquee[hidden] { display: none; }
  `,
  ambient: (s) => {
    const board = s.root.querySelector<HTMLElement>('#board')!
    const app = { marquee: { minPx: 4 } }
    const save = (ids: string[]) => s.say(`save(${JSON.stringify(ids)})`)
    const moveItem = (item: HTMLElement, dx: number, dy: number, done: 'keep' | 'undo' | null) => {
      const x = Number(item.dataset.x ?? 0)
      const y = Number(item.dataset.y ?? 0)
      if (done === 'undo') item.style.translate = `${x}px ${y}px`
      else item.style.translate = `${x + dx}px ${y + dy}px`
      if (done === 'keep') {
        item.dataset.x = String(x + dx)
        item.dataset.y = String(y + dy)
        s.say(`moveItem(${item.dataset.id}, ${Math.round(dx)}, ${Math.round(dy)})`)
      }
    }
    return { board, app, save, moveItem }
  },
})
