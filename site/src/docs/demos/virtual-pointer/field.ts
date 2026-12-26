import type { PointerField } from 'gesture-os'
import { defineDemo } from '../define'

type Tile = { id: string }

export default defineDemo({
  height: 340,
  html: (s) => `
    <p class="hint">${s.t('Two cursors are set by the code: ann holds her button down, bob only hovers. Tap a tile yourself: you are a third actor, “you”.', 'Le code place deux curseurs : ann garde son bouton appuyé, bob ne fait que survoler. Touchez une case vous-même : vous êtes un troisième acteur, « you ».')}</p>
    <div class="tile" data-tile="1" style="left: 70px; top: 60px">1</div>
    <div class="tile" data-tile="2" style="left: min(292px, calc(100% - 112px)); top: 170px">2</div>
    <div class="tile" data-tile="3" style="left: 40px; top: 210px">3</div>
    <div id="cursors"></div>`,
  css: `
    #demo { overflow: hidden; touch-action: none; user-select: none; -webkit-user-select: none; }
    .hint { position: absolute; left: 16px; right: 16px; bottom: 8px; margin: 0; color: var(--muted-foreground); font-size: 12px; pointer-events: none; }
    .tile { position: absolute; display: grid; place-items: center; width: 96px; height: 64px; border: 2px solid var(--border); border-radius: 12px; background: var(--card); cursor: pointer; }
    .tile[data-chosen] { border-color: var(--primary); }
    .cursor { position: fixed; z-index: 2; width: 14px; height: 14px; margin: -7px 0 0 -7px; border: 2px solid var(--foreground); border-radius: 50%; pointer-events: none; }
    .cursor[data-down] { background: var(--primary); border-color: var(--primary); }
    .cursor span { position: absolute; left: 14px; top: -4px; font-size: 12px; }
  `,
  ambient: (s) => {
    const tileAt = (x: number, y: number) => {
      const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-tile]')
      return el ? { id: el.dataset.tile! } : null
    }
    const choose = (tile: Tile, actor: string) => {
      const el = s.root.querySelector<HTMLElement>(`[data-tile="${tile.id}"]`)!
      el.toggleAttribute('data-chosen', true)
      el.textContent = `${tile.id}: ${actor}`
      s.say(`choose(${tile.id}, ${actor})`)
    }
    return { tileAt, choose }
  },
  ready: (stage, module) => {
    const field = module.field as PointerField<Tile>
    stage.root.addEventListener('pointerdown', (e) => {
      field.move('you', e.clientX, e.clientY)
      field.down('you')
    })
    stage.root.addEventListener('pointermove', (e) => field.move('you', e.clientX, e.clientY))
    stage.root.addEventListener('pointerup', () => field.up('you'))
    stage.root.addEventListener('pointercancel', () => field.cancel('you'))
    const layer = stage.root.querySelector<HTMLElement>('#cursors')!
    const drawn = new Map<string, HTMLElement>()
    const frame = () => {
      for (const p of field.pointers()) {
        let el = drawn.get(p.actor)
        if (!el) {
          el = layer.appendChild(document.createElement('div'))
          el.className = 'cursor'
          el.innerHTML = '<span></span>'
          el.firstElementChild!.textContent = p.actor
          drawn.set(p.actor, el)
        }
        el.style.left = `${p.x}px`
        el.style.top = `${p.y}px`
        el.toggleAttribute('data-down', p.isDown)
      }
      requestAnimationFrame(frame)
    }
    frame()
  },
})
