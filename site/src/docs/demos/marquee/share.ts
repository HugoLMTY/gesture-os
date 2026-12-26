import { attach, createGestures, marquee, marqueeTakes } from 'gesture-os'
import type { GestureEvent } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 400,
  html: (s) => `
    <p class="hint">${s.t('Drag to select with a rectangle (mouse or finger). Hold a part, then move it. A drag with the middle button pans the view.', 'Glissez pour sélectionner par rectangle (souris ou doigt). Restez sur une pièce, puis déplacez-la. Un glisser au bouton du milieu déplace la vue.')}</p>
    <div id="board">
      <div id="world">
        <div data-part="A" style="left: 40px; top: 40px">A</div>
        <div data-part="B" style="left: 170px; top: 90px">B</div>
        <div data-part="C" style="left: 80px; top: 170px">C</div>
      </div>
      <div class="band" hidden></div>
    </div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; }
    #board { position: relative; flex: 1; min-height: 0; overflow: hidden; border: 1px dashed var(--border); border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    #world { position: absolute; inset: 0; }
    [data-part] { position: absolute; display: grid; place-items: center; width: 64px; height: 56px; border: 2px solid var(--border); border-radius: 10px; background: var(--card); }
    [data-part][data-selected] { border-color: var(--primary); background: var(--primary); color: var(--primary-foreground); }
    [data-part][data-held] { box-shadow: 0 12px 32px #0006; }
    .band { position: absolute; border: 1px solid var(--primary); background: color-mix(in srgb, var(--primary) 14%, transparent); pointer-events: none; }
    .band[hidden] { display: none; }
  `,
  ambient: (s) => {
    const board = s.root.querySelector<HTMLElement>('#board')!
    const world = board.querySelector<HTMLElement>('#world')!
    const band = board.querySelector<HTMLElement>('.band')!
    const gestures = createGestures()
    attach(board, gestures)
    const parts = () => [...world.querySelectorAll<HTMLElement>('[data-part]')]
    const part = (id: string) => world.querySelector<HTMLElement>(`[data-part="${id}"]`)!

    const partAt = (x: number, y: number) =>
      parts().find((el) => {
        const box = el.getBoundingClientRect()
        return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
      })?.dataset.part ?? null
    const movePart = (id: string, e: GestureEvent) => {
      const el = part(id)
      const x = Number(el.dataset.x ?? 0)
      const y = Number(el.dataset.y ?? 0)
      el.toggleAttribute('data-held', e.phase !== 'end')
      const keep = !(e.phase === 'end' && e.cancelled)
      el.style.translate = keep ? `${x + e.dx}px ${y + e.dy}px` : `${x}px ${y}px`
      if (e.phase === 'end' && keep) {
        el.dataset.x = String(x + e.dx)
        el.dataset.y = String(y + e.dy)
        s.say(`movePart(${id})`)
      }
    }
    let view = { x: 0, y: 0 }
    const pan = (e: GestureEvent) => {
      const to = e.phase === 'end' && e.cancelled ? view : { x: view.x + e.dx, y: view.y + e.dy }
      world.style.translate = `${to.x}px ${to.y}px`
      if (e.phase === 'end') view = to
      s.say('pan(e)')
    }
    const selectRect = (e: GestureEvent) => {
      const m = marquee(e)
      const box = board.getBoundingClientRect()
      band.hidden = e.phase === 'end'
      Object.assign(band.style, { left: `${m.x - box.left - board.clientLeft}px`, top: `${m.y - box.top - board.clientTop}px`, width: `${m.width}px`, height: `${m.height}px` })
      if (e.phase !== 'end' || e.cancelled) return
      for (const el of parts()) el.toggleAttribute('data-selected', marqueeTakes(m, el.getBoundingClientRect()))
      s.say(`selectRect: ${parts().filter((el) => el.hasAttribute('data-selected')).map((el) => el.dataset.part).join(' ') || '∅'}`)
    }
    return { gestures, partAt, movePart, pan, selectRect }
  },
})
