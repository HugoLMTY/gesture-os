// Two tabs, each with its OWN free page (nothing is shared between them). Take a window by its bar and drag it to the edge that
// faces the other tab: it leaves this page and opens on the other, with its application, its state and its size. If the other tab
// cannot open it, it stays where you dropped it. `?side=left` and `?side=right` say which tab is which (the plan puts them side by side).
import { createApps, elementBox } from '../../dist/apps/index.js'
import { createHandoff, createHandoffSpatial, trackHandoffSpatial, broadcastTransport } from '../../dist/handoff/index.js'
import { createSpace, createSpaceStage, spaceWindowView, connectSpaceHandoff } from '../../dist/space/index.js'

const $ = (id) => document.getElementById(id)
const host = $('space')
const side = new URLSearchParams(location.search).get('side') === 'right' ? 'right' : 'left'
const other = side === 'left' ? 'right' : 'left'
document.title = `GestureOS space-send demo (${side})`
$('me').textContent = `${side} screen`
$('open-other').href = `?side=${other}`
const log = (text) => { $('log').textContent = `${text}\n${$('log').textContent}`.split('\n').slice(0, 4).join('\n') }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

// A small picture of a window, drawn by its application: what `thumbnail()` gives, shown on the card while a window is sent.
function picture(title, lines, big = false) {
  const c = document.createElement('canvas')
  c.width = 240
  c.height = 150
  const g = c.getContext('2d')
  g.fillStyle = '#1a2030'
  g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = '#3d6be5'
  g.fillRect(0, 0, c.width, 26)
  g.fillStyle = '#fff'
  g.font = '600 14px system-ui, sans-serif'
  g.fillText(title, 10, 18)
  g.textAlign = 'center'
  g.font = big ? '600 56px system-ui, sans-serif' : '15px system-ui, sans-serif'
  lines.slice(0, 5).forEach((line, i) => g.fillText(line, c.width / 2, big ? 108 : 52 + i * 20, c.width - 20))
  return c.toDataURL('image/png')
}

// ---- the applications. The left tab knows one more than the right one: "Secret" cannot be opened on the right.
const apps = createApps({ box: elementBox })
apps.register({
  id: 'counter', name: 'Counter',
  sizes: { min: { width: 180, height: 120 }, initial: { width: 240, height: 160 } },
  mount(el, ctx) {
    el.innerHTML = '<div class="app"><div class="big"></div><button type="button" data-gos-no-grab>+1</button></div>'
    let n = ctx.state?.n ?? 0
    const big = el.querySelector('.big')
    const draw = () => { big.textContent = String(n) }
    el.querySelector('button').addEventListener('click', () => { n += 1; draw() })
    draw()
    return { snapshot: () => ({ n }), thumbnail: () => picture('Counter', [String(n)], true), unmount() { el.textContent = '' } }
  },
})
apps.register({
  id: 'notes', name: 'Notes',
  sizes: { min: { width: 200, height: 140 }, initial: { width: 300, height: 200 } },
  mount(el, ctx) {
    el.innerHTML = '<div class="app"><textarea aria-label="Notes" placeholder="Type here, then send the window" data-gos-no-grab></textarea></div>'
    const area = el.querySelector('textarea')
    area.value = ctx.state?.text ?? ''
    return { snapshot: () => ({ text: area.value }), thumbnail: () => picture('Notes', (area.value || 'Empty note').split('\n')), unmount() { el.textContent = '' } }
  },
})
if (side === 'left') {
  apps.register({
    id: 'secret', name: 'Secret (left only)',
    sizes: { min: { width: 180, height: 120 }, initial: { width: 240, height: 140 } },
    mount(el) {
      el.innerHTML = '<div class="app"><div>Only the left screen knows this application.</div></div>'
      return { thumbnail: () => picture('Secret', ['Left screen only']), unmount() { el.textContent = '' } }
    },
  })
}

// ---- this tab's own page, in memory. The page stays controlled: the space proposes, we apply.
const page = side === 'left'
  ? { v: 1, elements: [
      { id: 'c', kind: 'window', app: 'counter', width: 240, height: 160, at: { to: 'page', corner: 'top-left', x: 40, y: 40 } },
      { id: 'n', kind: 'window', app: 'notes', width: 300, height: 200, at: { to: 'page', corner: 'top-left', x: 80, y: 240 } },
      { id: 's', kind: 'window', app: 'secret', width: 240, height: 140, at: { to: 'page', corner: 'top-right', x: 40, y: 40 } },
    ] }
  : { v: 1, elements: [] }
const MAX = 4
const space = createSpace({ page, view: { width: host.clientWidth, height: host.clientHeight }, apps, rules: { maxElements: MAX } })
space.on('commit', (e) => { space.setPage(e.page); chips() })
addEventListener('keydown', (e) => { if (e.key === 'Escape') space.cancel() })       // the example's own key

// ---- the handoff: this tab and the other one, side by side on a plan (320 x 200 mm each, 10 mm apart)
const transport = broadcastTransport({ name: `${side} tab` })
const handoff = createHandoff({ transport })
const spatial = createHandoffSpatial({ handoff, transport, device: side, size: () => ({ width: host.clientWidth, height: host.clientHeight }) })
spatial.place({ x: 0, y: 0, width: 320, height: 200 }, 'left')
spatial.place({ x: 330, y: 0, width: 320, height: 200 }, 'right')
trackHandoffSpatial(host, spatial)                         // data-gos-handoff* on the page: the edge aimed at shines

// The view is registered under itself, so the window grabbed is named to it at each grab (`aim`) and is the one sent and closed.
const windows = spaceWindowView(space)
handoff.register(windows, windows)
connectSpaceHandoff(space, spatial, { view: windows })

handoff.on('transfer', (e) => {
  if (e.phase === 'failed') log(`${e.role === 'source' ? 'not sent' : 'refused'}: ${e.message ?? e.reason}`)
  else if (e.phase === 'done') log(e.role === 'source' ? `sent to ${e.peer.name}` : `received from ${e.peer.name}`)
})
handoff.on('targets', () => chips())
spatial.on('aim', (a) => { if (a?.edge) log(`aiming at the ${a.edge} edge (${Math.round(a.progress * 100)}%)`) })

// ---- the stage: the frame of a window is drawn here
createSpaceStage(host, space, {
  frame(node, placed) {
    const app = apps.get(placed.element.app)
    node.innerHTML = `<div class="bar"><span class="title">${esc(app?.name ?? placed.element.app)}</span></div><div class="body"></div>`
    return node.querySelector('.body')
  },
})

// ---- the cards. The library draws none: the host does. One follows the pointer of the window being sent, one shows on the other
// screen where it is coming in. Both show the picture of the window when there is one, else the name.
function card(kind) {
  const node = document.createElement('div')
  node.className = `card ${kind}`
  node.innerHTML = '<img alt=""><span></span>'
  host.append(node)
  const img = node.querySelector('img')
  return {
    show(image, name, x, y) {
      if (image) img.src = image
      img.hidden = !image
      node.querySelector('span').textContent = name
      node.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
      node.classList.add('on')
    },
    hide() { node.classList.remove('on') },
  }
}
const CARD = { width: 176, height: 140 }
const within = (v, max) => Math.min(Math.max(v, 8), Math.max(8, max - 8))

const out = card('out')
let aim = null
const drawOut = () => {
  const grab = space.grabs().find((g) => g.kind === 'move')
  const element = grab && space.page.elements.find((e) => e.id === grab.id)
  if (!aim?.edge || !element) { out.hide(); return }
  const x = within(aim.at.x - (aim.edge === 'right' ? CARD.width + 16 : -16), host.clientWidth - CARD.width)
  const y = within(aim.at.y + 16, host.clientHeight - CARD.height)
  out.show(space.thumbnailOf(element.id), `to ${aim.target.name}`, x, y)
}
spatial.on('aim', (a) => { aim = a; drawOut() })
space.on('thumbnail', drawOut)                            // the picture asked for at the start of the drag arrives after it

const into = card('in')
spatial.on('incoming', (i) => {
  if (!i) { into.hide(); return }
  const x = i.edge === 'left' ? 16 : i.edge === 'right' ? host.clientWidth - CARD.width - 16 : i.pos * host.clientWidth - CARD.width / 2
  const y = i.edge === 'top' ? 16 : i.edge === 'bottom' ? host.clientHeight - CARD.height - 16 : i.pos * host.clientHeight - CARD.height / 2
  into.show(i.image, `from ${i.from.name}`, within(x, host.clientWidth - CARD.width), within(y, host.clientHeight - CARD.height))
})

// ---- the toolbar
function chips() {
  const t = handoff.targets()
  $('chips').textContent = t.length ? `connected to the ${other} screen` : `no other screen: open the ${other} one in a second tab`
  $('count').textContent = `${space.page.elements.length} / ${MAX} windows`
}
chips()
for (const b of document.querySelectorAll('[data-open]')) b.addEventListener('click', () => {
  if (space.open(b.dataset.open) === null) log('cannot open: the page is full')
})
$('fill').addEventListener('click', () => {
  // The refusal case: a full page cannot take a window, so the other tab's window stays where it was.
  while (space.open('counter') !== null) { /* until the page says it is full */ }
  log('this page is full now: a window sent here will be refused')
})
