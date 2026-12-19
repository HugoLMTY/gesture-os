// Two tabs share one free page. The page itself is a replicated document (`createShared`, key `page`): a drop is proposed by the
// space (`commit`), written to the document, and every tab applies it with `setPage`. What the document cannot say is the gesture:
// `connectSpaceLive` sends it, on a channel of the canvas of the page, so the other tab sees the window move while it is held, cannot
// take it, finds it where it was dropped, or gets it back when the gesture is cancelled (Escape here).
import { createApps, elementBox } from '../../dist/apps/index.js'
import { broadcastTransport, createPresence, createPlaces, createShared } from '../../dist/presence/index.js'
import { createSpace, createSpaceStage, connectSpaceLive } from '../../dist/space/index.js'

const $ = (id) => document.getElementById(id)
const host = $('space')
const log = (text) => { $('log').textContent = `${text}\n${$('log').textContent}`.split('\n').slice(0, 4).join('\n') }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

// ---- the applications: three small windows
const apps = createApps({ box: elementBox })
apps.register({
  id: 'clock', name: 'Clock',
  sizes: { min: { width: 200, height: 120 }, initial: { width: 300, height: 180 } },
  mount(el) {
    el.innerHTML = '<div class="app"><div class="big"></div></div>'
    const big = el.querySelector('.big')
    const draw = () => { big.textContent = new Date().toLocaleTimeString([], { hour12: false }) }
    let timer = 0
    const run = () => { draw(); clearInterval(timer); timer = setInterval(draw, 500) }
    run()
    return { pause() { clearInterval(timer) }, resume: run, unmount() { clearInterval(timer); el.textContent = '' } }
  },
})
apps.register({
  id: 'counter', name: 'Counter',
  sizes: { min: { width: 180, height: 120 }, initial: { width: 260, height: 180 } },
  mount(el, ctx) {
    el.innerHTML = '<div class="app"><div class="big"></div><button type="button" data-gos-no-grab>+1</button></div>'
    let n = ctx.state?.n ?? 0
    const big = el.querySelector('.big')
    const draw = () => { big.textContent = String(n) }
    el.querySelector('button').addEventListener('click', () => { n += 1; draw() })
    draw()
    return { snapshot: () => ({ n }), unmount() { el.textContent = '' } }
  },
})
apps.register({
  id: 'notes', name: 'Notes',
  sizes: { min: { width: 200, height: 140 }, initial: { width: 320, height: 220 } },
  mount(el) {
    el.innerHTML = '<div class="app"><textarea aria-label="Notes" placeholder="Write here (not shared)"></textarea></div>'
    return { unmount() { el.textContent = '' } }
  },
})

// ---- who is here, the places, the shared document
const transport = broadcastTransport({ name: `Tab ${Math.random().toString(36).slice(2, 5)}` })
const presence = createPresence({ transport, session: 'space-live-demo' })
$('me').textContent = transport.self.name
const places = createPlaces({ presence })
const canvas = places.canvas('page', { shown: true })             // the canvas of the page: here() says who shows it
const shared = createShared({ presence, name: 'space-live-page' })

function startPage() {
  return {
    v: 1,
    elements: [
      { id: 'clock', kind: 'window', app: 'clock', width: 300, height: 180, at: { to: 'page', corner: 'top-left', x: 40, y: 40 } },
      { id: 'counter', kind: 'window', app: 'counter', width: 260, height: 180, at: { to: 'element', id: 'clock', side: 'right', align: 'start', gap: 16, offset: 0 } },
      { id: 'notes', kind: 'window', app: 'notes', width: 320, height: 220, at: { to: 'page', corner: 'bottom-right', x: 40, y: 40 } },
    ],
  }
}

const space = createSpace({ page: shared.get('page') ?? startPage(), view: { width: host.clientWidth, height: host.clientHeight }, apps })

// The page stays controlled: the space proposes, the document is written, every tab (this one too) applies what the document says.
space.on('commit', (e) => { if (!shared.set('page', e.page)) space.setPage(space.page) })       // refused here: the window goes back
shared.on('change', ({ changes }) => {
  for (const c of changes) if (c.key === 'page' && c.value !== undefined) space.setPage(c.value)
})
// The first tab writes the page once the others have answered (or nobody is there); the others take it.
shared.on('synced', () => { if (shared.get('page') === undefined) shared.set('page', startPage()) })
$('reset').addEventListener('click', () => { shared.set('page', startPage()) })

// The gesture: the grabs of this tab go to the channel `space` of the canvas, and what the others hold comes back as `space.hold`.
connectSpaceLive(space, canvas, { me: presence.self.id })
// Escape cancels the grab in progress (the example's own key; the library reads no key). The other tab gets the window back.
addEventListener('keydown', (e) => { if (e.key === 'Escape') space.cancel() })

// ---- the stage: the frame of a window is drawn here, the holder's name and colour come from the presence
const holderOf = (id) => presence.participants().find((p) => p.id === id)
createSpaceStage(host, space, {
  frame(node, placed) {
    const app = apps.get(placed.element.app)
    node.innerHTML =
      `<span class="holder"></span><div class="bar"><span class="title">${esc(app?.name ?? placed.element.app)}</span></div><div class="body"></div>`
    return node.querySelector('.body')
  },
  update(node) {
    const id = node.getAttribute('data-gos-held')
    const who = id === null ? undefined : holderOf(id)
    const label = node.querySelector('.holder')
    if (label) { const text = id === null ? '' : who?.name ?? id; if (label.textContent !== text) label.textContent = text }
    if (who) node.style.setProperty('--held-color', who.color)
    else node.style.removeProperty('--held-color')
  },
})
space.on('hold', ({ holds }) => { log(holds.length ? `held elsewhere: ${holds.map((h) => `${h.id} by ${holderOf(h.by)?.name ?? h.by}`).join(', ')}` : 'nothing held elsewhere') })

// ---- the others
function drawChips() {
  const box = $('chips')
  const others = presence.participants().filter((p) => !p.self)
  box.replaceChildren(...(others.length ? others : [document.createTextNode('no other screen')]).map((p) => {
    if (!p.id) return p
    const chip = document.createElement('span')
    chip.className = 'chip'
    chip.innerHTML = `<i style="background:${p.color}"></i>${esc(p.name)}`
    return chip
  }))
}
presence.on('participants', drawChips)
drawChips()
// A page that was already in the document when this tab opened (the document may arrive after the first paint).
if (shared.get('page') !== undefined) space.setPage(shared.get('page'))
