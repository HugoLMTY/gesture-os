import { defineDemo } from '../define'

type Shape = { id: string; x: number; y: number; width: number; height: number }
type Box = { x: number; y: number; width: number; height: number }

export default defineDemo({
  height: 420,
  html: (s) => `
    <p class="hint">${s.t('Tap a shape (Shift adds), double-tap to rename, drag one to move it, drag the background for a rectangle. Right click or long press opens a menu.', 'Touchez une forme (Maj ajoute), deux fois pour la renommer, faites-la glisser pour la déplacer, partez du fond pour un rectangle. Clic droit ou appui long : un menu.')}</p>
    <div id="board"><div class="band" hidden></div></div>
    <div id="ring" hidden></div>
    <div class="menu" hidden></div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; }
    #board { position: relative; flex: 1; min-height: 0; overflow: hidden; border: 1px dashed var(--border); border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    .shape { position: absolute; display: grid; place-items: center; border: 2px solid var(--border); border-radius: 12px; background: var(--card); cursor: grab; }
    .shape[data-selected] { border-color: var(--primary); background: var(--primary); color: var(--primary-foreground); }
    .band { position: absolute; z-index: 2; border: 1px solid var(--primary); background: color-mix(in srgb, var(--primary) 14%, transparent); pointer-events: none; }
    #ring { position: fixed; top: -24px; left: -24px; z-index: 3; width: 48px; height: 48px; border-radius: 50%; background: conic-gradient(var(--primary) calc(var(--p, 0) * 1turn), transparent 0); -webkit-mask: radial-gradient(circle, transparent 18px, #000 19px); mask: radial-gradient(circle, transparent 18px, #000 19px); pointer-events: none; }
    #ring[hidden], .band[hidden], .menu[hidden] { display: none; }
    .menu { position: fixed; z-index: 4; padding: 8px 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); box-shadow: 0 8px 24px #0004; pointer-events: none; }
  `,
  ambient: (s) => {
    const board = s.root.querySelector<HTMLElement>('#board')!
    const ring = s.root.querySelector<HTMLElement>('#ring')!
    const band = board.querySelector<HTMLElement>('.band')!
    const menu = s.root.querySelector<HTMLElement>('.menu')!
    const origin = () => board.getBoundingClientRect()
    const at = [
      { id: 'A', left: 0.08, top: 0.12 },
      { id: 'B', left: 0.55, top: 0.2 },
      { id: 'C', left: 0.3, top: 0.62 },
    ]
    // The shapes speak in client pixels, as the example asks; what is kept is their place in the board.
    const shapes: Shape[] = at.map(({ id, left, top }) => {
      const local = { x: left * board.clientWidth, y: top * board.clientHeight }
      return {
        id,
        width: 72,
        height: 56,
        get x() { return local.x + origin().left + board.clientLeft },
        set x(value) { local.x = value - origin().left - board.clientLeft },
        get y() { return local.y + origin().top + board.clientTop },
        set y(value) { local.y = value - origin().top - board.clientTop },
      }
    })
    const selected = new Set<string>()
    const names = new Map(shapes.map((shape) => [shape.id, shape.id]))
    const els = new Map(shapes.map((shape) => {
      const el = board.appendChild(document.createElement('div'))
      el.className = 'shape'
      return [shape.id, el]
    }))
    const draw = (box?: Box) => {
      const o = origin()
      for (const shape of shapes) {
        const el = els.get(shape.id)!
        el.textContent = names.get(shape.id)!
        el.toggleAttribute('data-selected', selected.has(shape.id))
        Object.assign(el.style, { left: `${shape.x - o.left - board.clientLeft}px`, top: `${shape.y - o.top - board.clientTop}px`, width: `${shape.width}px`, height: `${shape.height}px` })
      }
      band.hidden = !box
      if (box) Object.assign(band.style, { left: `${box.x - o.left - board.clientLeft}px`, top: `${box.y - o.top - board.clientTop}px`, width: `${box.width}px`, height: `${box.height}px` })
    }
    draw()
    addEventListener('resize', () => draw())
    addEventListener('pointerdown', () => (menu.hidden = true), true)
    const shapeAt = (x: number, y: number) =>
      [...shapes].reverse().find((b) => x >= b.x && y >= b.y && x <= b.x + b.width && y <= b.y + b.height) ?? null
    const openMenu = (x: number, y: number) => {
      menu.textContent = `openMenu(${Math.round(x)}, ${Math.round(y)})`
      menu.hidden = false
      menu.style.left = `${Math.min(x, innerWidth - menu.offsetWidth - 8)}px`
      menu.style.top = `${Math.min(y, innerHeight - menu.offsetHeight - 8)}px`
    }
    const rename = (shape: Shape) => {
      names.set(shape.id, `${names.get(shape.id)}′`)
      s.say(`rename(${shape.id})`)
      draw()
    }
    const save = () => s.say('save()')
    return { board, ring, shapes, selected, shapeAt, draw, openMenu, rename, save }
  },
})
