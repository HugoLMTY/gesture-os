import { capturePointer } from '../../dist/index.js'
import {
  approxSizeMm, attachCursorCrossing, broadcastTransport, createCursorCrossing, createHandoff, createHandoffSpatial,
  trackWindowPlacement,
} from '../../dist/handoff/index.js'

const $ = (id) => document.getElementById(id)
const side = new URLSearchParams(location.search).get('side')

// ---- the screens and where they are ----
const device = side ?? (sessionStorage.gosDevice ??= `screen-${Math.random().toString(36).slice(2, 8)}`)
const desktop = (localStorage.gosDesktop ??= `desk-${Math.random().toString(36).slice(2, 8)}`)
const name = side ? `${side[0].toUpperCase()}${side.slice(1)} screen` : `Window ${device.slice(-3)}`
const transport = broadcastTransport({ name, channel: 'gos-crossing-demo' })
const handoff = createHandoff({ transport })
const size = () => ({ width: innerWidth, height: innerHeight })
const spatial = createHandoffSpatial({
  handoff, transport, device, size,
  desktop: side ? undefined : desktop,
  neighbours: { reach: 'direction' },
})
$('me').textContent = name
// Two windows of one desktop place themselves from where they are, until someone places them by hand: a button
// stops that in both windows, or each would go on putting itself back where its window is.
const stopTracking = side ? () => {} : trackWindowPlacement(spatial)
const byHand = new BroadcastChannel('gos-crossing-demo-by-hand')
byHand.onmessage = () => stopTracking()

const other = () => spatial.screens().find((s) => !s.self && s.peer)
/** Places both screens by hand, side by side. */
function place(mine) {
  const o = other()
  if (!o) return false
  stopTracking()
  byHand.postMessage(true)
  const { width, height } = approxSizeMm(innerWidth, innerHeight)
  spatial.place({ x: mine === 'left' ? 0 : width, y: 0, width, height })
  spatial.place({ x: mine === 'left' ? width : 0, y: 0, width, height }, o.device)
  return true
}
$('to-left').onclick = () => place('left')
$('to-right').onclick = () => place('right')
let placed = false
const onScreens = () => {
  $('others').textContent = other() ? `with ${other().name}` : 'no other screen: open this page in a second window'
  if (side && !placed) placed = place(side)
}
spatial.on('screens', onScreens)
onScreens()

// ---- the crossing ----
const crossing = createCursorCrossing({ transport, spatial, size })
const binding = attachCursorCrossing(crossing)

// The library draws nothing: the edge hint, the line while away and the guests' cursors are the app's.
function drawEdge() {
  const hint = $('hint')
  const e = crossing.edge
  hint.style.display = e ? 'block' : 'none'
  if (!e) return
  hint.className = e.edge
  hint.style.setProperty('--pos', String(Math.min(0.9, e.pos)))
  hint.style.opacity = String(0.3 + 0.7 * e.progress)
  hint.firstElementChild.textContent = crossing.state === 'blocked' ? `${e.target.name}: click to cross` : e.target.name
}
function drawAway() {
  const a = crossing.away
  $('away').style.display = a ? 'block' : 'none'
  $('away').textContent = a ? `Your cursor is on ${a.name}, Escape brings it back` : ''
}
crossing.on('edge', drawEdge)
crossing.on('state', drawEdge)
crossing.on('away', drawAway)

const cursors = new Map()
crossing.on('guest', ({ type, guest }) => {
  let el = cursors.get(guest.id)
  if (type === 'leave') { el?.remove(); cursors.delete(guest.id); return }
  if (!el) {
    el = document.createElement('div')
    el.className = 'guest'
    el.innerHTML = '<svg width="20" height="26" viewBox="0 0 20 26"><path d="M1 1v20l5-5 4 9 4-2-4-8h8z" stroke="#fff" stroke-width="1.5"/></svg><b></b>'
    el.querySelector('path').style.fill = guest.color
    el.querySelector('b').style.background = guest.color
    el.querySelector('b').textContent = guest.name
    document.body.append(el)
    cursors.set(guest.id, el)
  }
  el.style.transform = `translate(${guest.x - 1}px, ${guest.y - 1}px)`
})

// ---- things to try ----
const counts = { one: 0, two: 0 }
for (const id of ['one', 'two']) $(id).onclick = () => { $(id).querySelector('output').textContent = String(++counts[id]) }
$('range').oninput = () => { $('level').textContent = $('range').value }
for (let i = 1; i <= 40; i++) $('list').append(Object.assign(document.createElement('li'), { textContent: `Line ${i}` }))

const box = $('box')
let grab = null
box.addEventListener('pointerdown', (e) => {
  grab = { id: e.pointerId, x: e.clientX - box.offsetLeft, y: e.clientY - box.offsetTop }
  capturePointer(box, e.pointerId)                     // `setPointerCapture` would refuse a guest's pointer
})
box.addEventListener('pointermove', (e) => {
  if (grab?.id !== e.pointerId) return
  box.style.left = `${e.clientX - grab.x}px`
  box.style.top = `${e.clientY - grab.y}px`
})
for (const type of ['pointerup', 'pointercancel']) box.addEventListener(type, () => { grab = null })

// ---- for check.cjs ----
window.demo = { crossing, binding, spatial }
window.demoState = () => ({
  state: crossing.state,
  away: crossing.away,
  guests: crossing.guests(),
  neighbours: spatial.neighbours().map((n) => ({ edge: n.edge, peer: n.peer })),
  locked: binding.locked,
  supported: binding.supported,
  counts: { ...counts },
  box: { left: box.offsetLeft, top: box.offsetTop },
  scroll: $('list').scrollTop,
  level: Number($('range').value),
})
