import { attach, createGestures } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 360,
  html: (s) => `
    <p class="hint">${s.t('Drag at once to pan the map. Hold the crate a moment, then move it. Escape undoes.', 'Glissez tout de suite pour déplacer la vue. Restez appuyé un instant sur la caisse, puis déplacez-la. Échap annule.')}</p>
    <div id="board"><div id="world"><div id="crate">${s.t('Crate', 'Caisse')}</div></div></div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; }
    #board { position: relative; flex: 1; min-height: 0; overflow: hidden; border: 1px dashed var(--border); border-radius: 12px; background: radial-gradient(var(--border) 1.5px, transparent 2px) 0 0 / 32px 32px; touch-action: none; cursor: grab; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    #world { position: absolute; inset: 0; }
    #crate { position: absolute; left: 30%; top: 40%; display: grid; place-items: center; width: 80px; height: 80px; border: 2px solid var(--border); border-radius: 12px; background: var(--card); }
    #crate[data-held] { border-color: var(--primary); box-shadow: 0 12px 32px #0006; }
  `,
  ambient: (s) => {
    const board = s.root.querySelector<HTMLElement>('#board')!
    const world = board.querySelector<HTMLElement>('#world')!
    const crate = board.querySelector<HTMLElement>('#crate')!
    const gestures = createGestures()
    attach(board, gestures)

    let view = { x: 0, y: 0 }
    let shown = view
    const place = (to: { x: number; y: number }) => {
      shown = to
      world.style.translate = `${to.x}px ${to.y}px`
      board.style.backgroundPosition = `${to.x}px ${to.y}px`
    }
    const pan = (dx: number, dy: number) => place({ x: view.x + dx, y: view.y + dy })
    const keepPan = () => {
      view = shown
      s.say('keepPan()')
    }
    const resetPan = () => {
      place(view)
      s.say('resetPan()')
    }

    let from = { x: 0, y: 0 }
    let offset = { x: 0, y: 0 }
    const grab = (x: number, y: number) => {
      const box = crate.getBoundingClientRect()
      if (x < box.left || x > box.right || y < box.top || y > box.bottom) return false
      from = { x: crate.offsetLeft, y: crate.offsetTop }
      offset = { x: x - box.left, y: y - box.top }
      crate.toggleAttribute('data-held', true)
      s.say('grab()')
      return true
    }
    const moveTo = (x: number, y: number) => {
      const box = world.getBoundingClientRect()
      crate.style.left = `${x - box.left - offset.x}px`
      crate.style.top = `${y - box.top - offset.y}px`
    }
    const commitMove = () => {
      crate.removeAttribute('data-held')
      s.say('commitMove()')
    }
    const undoMove = () => {
      crate.style.left = `${from.x}px`
      crate.style.top = `${from.y}px`
      crate.removeAttribute('data-held')
      s.say('undoMove()')
    }
    return { gestures, pan, keepPan, resetPan, grab, moveTo, commitMove, undoMove }
  },
})
