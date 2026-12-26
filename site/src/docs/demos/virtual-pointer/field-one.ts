import { createPointerField } from 'gesture-os'
import { defineDemo } from '../define'

type Tile = { id: string }
type Message = { type: 'move' | 'down' | 'up' | 'leave'; id: string; x: number; y: number }

export default defineDemo({
  height: 340,
  html: (s) => `
    <p class="hint">${s.t('This page plays the server: your pointer is sent as messages from “you”, and a second actor, ann, presses tiles on her own. A tile lights while anyone holds it.', 'Cette page joue le serveur : votre pointeur part en messages de « you », et un second acteur, ann, appuie sur des cases de son côté. Une case s’allume tant que quelqu’un la tient.')}</p>
    <div id="tiles"><div class="tile" data-tile="1">1</div><div class="tile" data-tile="2">2</div><div class="tile" data-tile="3">3</div><div class="tile" data-tile="4">4</div></div>
    <div id="cursors"></div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; overflow: hidden; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; pointer-events: none; }
    #tiles { flex: 1; display: grid; grid-template-columns: 1fr 1fr; gap: 24px; padding: 16px; }
    .tile { display: grid; place-items: center; border: 2px solid var(--border); border-radius: 12px; background: var(--card); cursor: pointer; }
    .tile[data-lit] { border-color: var(--primary); background: var(--primary); color: var(--primary-foreground); }
    .cursor { position: fixed; z-index: 2; width: 14px; height: 14px; margin: -7px 0 0 -7px; border: 2px solid var(--foreground); border-radius: 50%; pointer-events: none; }
    .cursor[data-down] { background: var(--foreground); }
    .cursor span { position: absolute; left: 14px; top: -4px; font-size: 12px; color: var(--foreground); }
  `,
  ambient: (s) => {
    const tiles = [...s.root.querySelectorAll<HTMLElement>('[data-tile]')]
    const byId = new Map(tiles.map((el) => [el.dataset.tile!, { id: el.dataset.tile! }]))
    const field = createPointerField<Tile>({
      targetAt: (x, y) => byId.get(document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-tile]')?.dataset.tile ?? '') ?? null,
    })
    const layer = s.root.querySelector<HTMLElement>('#cursors')!
    const drawn = new Map<string, HTMLElement>()
    let deliver: (m: Message) => void = () => {}
    const socket = {
      onMessage(fn: (m: Message) => void) {
        deliver = fn
      },
    }
    const send = (type: Message['type'], id: string, x = 0, y = 0) => {
      deliver({ type, id, x, y })
      if (type === 'leave') {
        drawn.get(id)?.remove()
        drawn.delete(id)
      }
    }
    s.root.addEventListener('pointerdown', (e) => send('down', 'you', e.clientX, e.clientY))
    s.root.addEventListener('pointermove', (e) => send('move', 'you', e.clientX, e.clientY))
    s.root.addEventListener('pointerup', (e) => {
      send('up', 'you', e.clientX, e.clientY)
      if (e.pointerType !== 'mouse') send('leave', 'you')
    })
    s.root.addEventListener('pointercancel', () => send('leave', 'you'))
    s.root.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse') send('leave', 'you')
    })
    // ann: to a tile, hold it for a second, let go, on to the next one.
    let step = 0
    setInterval(() => {
      const box = tiles[Math.floor(step / 3) % tiles.length]!.getBoundingClientRect()
      const type = (['move', 'down', 'up'] as const)[step % 3]!
      send(type, 'ann', box.left + box.width * 0.75, box.top + box.height * 0.7)
      step++
    }, 900)

    const light = (held: ReadonlySet<Tile>) => {
      const ids = new Set([...held].map((tile) => tile.id))
      for (const el of tiles) el.toggleAttribute('data-lit', ids.has(el.dataset.tile!))
    }
    const drawCursor = (actor: string, x: number, y: number, down: boolean) => {
      let el = drawn.get(actor)
      if (!el) {
        el = layer.appendChild(document.createElement('div'))
        el.className = 'cursor'
        el.innerHTML = '<span></span>'
        el.firstElementChild!.textContent = actor
        drawn.set(actor, el)
      }
      el.style.left = `${x}px`
      el.style.top = `${y}px`
      el.toggleAttribute('data-down', down)
    }
    return { field, socket, light, drawCursor }
  },
})
