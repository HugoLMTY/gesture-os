// An app with a 3D view and a bench, and neither pages nor apps: each view is a canvas of the app, wired where `attach` is called.
import { attach, createGestures } from '../../dist/index.js'
import { broadcastTransport, createPresence, createPlaces } from '../../dist/presence/index.js'

const $ = (id) => document.getElementById(id)
const log = (text) => { $('log').textContent = `${text}\n${$('log').textContent}`.split('\n').slice(0, 4).join('\n') }

const transport = broadcastTransport({ name: `Tab ${Math.random().toString(36).slice(2, 5)}` })
// Tabs of one browser: the presence starts once the transports have met. A tab that opens while another one is there can lose
// that tab's first presence message (it travels before the transport's own hello), so it would never list it.
await new Promise((resolve) => setTimeout(resolve, 300))
const presence = createPresence({ transport, session: 'places-demo' })
$('me').textContent = transport.self.name

const places = createPlaces({ presence })               // neither pages nor apps: nothing else to give
const VIEWS = ['view3d', 'bench']
const canvases = Object.fromEntries(VIEWS.map((id) => [id, places.canvas(id)]))
const gestures = createGestures()
// Shown while the element is on screen; the pointer over it is my cursor. No pointer capture: the bench has a button inside.
for (const id of VIEWS) attach($(id), gestures, { canvas: canvases[id], capture: false, preventContextMenu: false })

// The tabs: the hidden view leaves the screen, so its canvas is no longer shown.
function showView(id) {
  for (const v of VIEWS) { $(v).hidden = v !== id; $(`tab-${v}`).setAttribute('aria-pressed', String(v === id)) }
}
for (const v of VIEWS) $(`tab-${v}`).onclick = () => showView(v)

// The cursors of the others, only on the view that is theirs too: the space says which.
function drawCursors() {
  for (const id of VIEWS) {
    const layer = $(id)
    for (const el of [...layer.querySelectorAll('.cursor')]) el.remove()
    for (const p of presence.participants()) {
      if (p.self || !p.cursor || p.cursor.space !== canvases[id].space) continue
      const el = document.createElement('div')
      el.className = `cursor${p.cursor.down ? ' down' : ''}`
      el.dataset.id = p.id
      el.style.cssText = `left:${p.cursor.x * 100}%;top:${p.cursor.y * 100}%;background:${p.color}`
      el.innerHTML = `<span>${p.name}</span>`
      layer.append(el)
    }
  }
}
presence.on('cursor', drawCursors)

// Who is here, on which view, and a button that follows them.
function drawChips() {
  const others = presence.participants().filter((p) => !p.self)
  const box = $('chips')
  box.replaceChildren(...(others.length ? others : [document.createTextNode('no other screen')]).map((p) => {
    if (!p.id) return p
    const chip = document.createElement('span')
    chip.className = 'chip'
    const where = places.placeOf(p.id)?.canvases.join(' + ') || 'nothing shown'
    chip.innerHTML = `<i style="background:${p.color}"></i>${p.name} <span class="where">${where}</span>`
    const b = document.createElement('button')
    b.textContent = presence.self.following === p.id ? 'Following' : 'Follow'
    b.onclick = () => presence.follow(p.id)
    chip.append(b)
    return chip
  }))
  $('stop').hidden = presence.self.following === null
  drawCursors()
}
presence.on('participants', drawChips)
presence.on('follow', ({ id }) => { log(id ? `following ${presence.get(id)?.name}` : 'not following'); drawChips() })
places.on('place', drawChips)
for (const id of VIEWS) canvases[id].on('here', () => log(`${id}: ${canvases[id].here().map((p) => p.name).join(', ') || 'nobody'}`))
$('stop').onclick = () => presence.follow(null)

// The one I follow is on a view I do not show: showing it is mine to do.
for (const id of VIEWS) canvases[id].on('bring', ({ from }) => { log(`${presence.get(from)?.name} is on ${id}: bringing it`); showView(id) })

// The bench: a counter shared by the screens that show it.
const trial = canvases.bench.channel('trial')
const draw = () => { $('count').textContent = String(trial.state().count ?? 0) }
trial.on('state', draw)
$('inc').onclick = () => trial.set({ count: (trial.state().count ?? 0) + 1 })
draw()
drawChips()
