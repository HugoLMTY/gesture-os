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
    return { snapshot: () => ({ n }), unmount() { el.textContent = '' } }
  },
})
apps.register({
  id: 'notes', name: 'Notes',
  sizes: { min: { width: 200, height: 140 }, initial: { width: 300, height: 200 } },
  mount(el, ctx) {
    el.innerHTML = '<div class="app"><textarea aria-label="Notes" placeholder="Type here, then send the window" data-gos-no-grab></textarea></div>'
    const area = el.querySelector('textarea')
    area.value = ctx.state?.text ?? ''
    return { snapshot: () => ({ text: area.value }), unmount() { el.textContent = '' } }
  },
})
if (side === 'left') {
  apps.register({
    id: 'secret', name: 'Secret (left only)',
    sizes: { min: { width: 180, height: 120 }, initial: { width: 240, height: 140 } },
    mount(el) {
      el.innerHTML = '<div class="app"><div>Only the left screen knows this application.</div></div>'
      return { unmount() { el.textContent = '' } }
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
