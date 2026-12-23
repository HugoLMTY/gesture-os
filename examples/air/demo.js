// A cursor that is not the mouse (the ring, 160 px to the right of it) acting on a real page. The mouse button is its
// "pinch", the arrows move it and Space presses. Build first: this imports `dist/`.
// `node examples/air/check.cjs` drives this page in a headless browser.
import { airLabel, attach, capturePointer, createAirPointer, createGestures, createVirtualPointer } from '../../dist/index.js'
import { createLayout } from '../../dist/layout/index.js'

const $ = (id) => document.getElementById(id)
const shield = $('shield')
const ring = $('ring')
const events = []
const say = (text) => {
  events.push(text)
  $('log').textContent = events.slice(-6).join(' · ')
}
window.demoEvents = events

// ---- the page: ordinary listeners, nothing knows about the air pointer
$('hello').addEventListener('click', () => say('hello clicked'))
$('off').addEventListener('click', () => say('disabled clicked'))
$('check').addEventListener('change', (e) => say(`checkbox ${e.target.checked}`))
$('range').addEventListener('input', (e) => { $('level').textContent = e.target.value })
$('range').addEventListener('change', (e) => say(`range ${e.target.value}`))

// A square with its own Gestures, wired with `attach`.
const square = $('square')
const gestures = createGestures()
attach(square, gestures)
let at = { x: 20, y: 20 }
const place = (x, y) => { square.style.left = `${x}px`; square.style.top = `${y}px` }
gestures.on('tap', () => { say('square tap'); return true })
gestures.on('hold', () => { say('square hold'); return true })
gestures.on('holdProgress', (e) => square.style.setProperty('--p', String(e.phase === 'end' ? 0 : e.progress)))
const drag = (e) => {
  place(at.x + e.dx, at.y + e.dy)
  if (e.phase === 'end') {
    if (!e.cancelled) at = { x: at.x + e.dx, y: at.y + e.dy }
    else place(at.x, at.y)
    say(`square ${e.type} ${Math.round(e.dx)},${Math.round(e.dy)}`)
  }
  return true
}
gestures.on('drag', drag)
gestures.on('holdDrag', drag)

// A pill torn off at the press: the element that was pressed leaves the page, so the tray around it takes the pointer.
const tray = $('tray')
const pill = $('pill')
let ghost = null
const follow = (e) => { ghost.style.left = `${e.clientX}px`; ghost.style.top = `${e.clientY}px` }
tray.addEventListener('pointerdown', (e) => {
  if (e.target !== pill || e.button !== 0) return
  ghost = document.createElement('div')
  ghost.id = 'ghost'
  ghost.textContent = pill.textContent
  follow(e)
  document.body.append(ghost)
  pill.remove()
  capturePointer(tray, e.pointerId)
})
tray.addEventListener('pointermove', (e) => { if (ghost) follow(e) })
const putDown = (e) => {
  if (!ghost) return
  ghost.remove()
  ghost = null
  tray.append(pill)
  if (e.type !== 'pointerup') return
  const r = tray.getBoundingClientRect()
  pill.style.left = `${e.clientX - r.left - pill.offsetWidth / 2}px`
  pill.style.top = `${e.clientY - r.top - pill.offsetHeight / 2}px`
  say('pill put down')
}
tray.addEventListener('pointerup', putDown)
tray.addEventListener('pointercancel', putDown)

// A tiny layout: three items in a bar, drawn by hand. `layout.item` reads the pointer events of each button.
let count = 0
const layout = createLayout($('dock'), {
  version: 1,
  zones: { bar: { kind: 'dock', items: ['add', 'reset', 'info'] } },
  items: {
    add: { type: 'action', icon: 'plus', label: 'Count' },
    reset: { type: 'action', icon: 'rotate-ccw', label: 'Reset' },
    info: { type: 'action', icon: 'info', label: 'Info' },
  },
})
layout.on('add:tap', () => { $('count').textContent = String(++count); return true })
layout.on('reset:tap', () => { count = 0; $('count').textContent = '0'; return true })
layout.on('info:tap', () => { say('info tapped'); return true })
const nav = document.createElement('nav')
$('dock').append(nav)
layout.zone(nav, 'bar')
for (const item of layout.view().zones[0].entries.map((e) => e.item)) {
  const button = document.createElement('button')
  button.type = 'button'
  button.id = `item-${item.id}`
  button.textContent = item.label
  nav.append(button)
  layout.item(button, item.id, 'bar')
  // the keyboard only: a pointer's click has a detail of 1 or more
  button.addEventListener('click', (e) => { if (e.detail === 0) layout.emit(item.id, 'tap', { source: 'key' }) })
}

// ---- a surface of the app's own (a canvas): the press goes to a plain virtual pointer
const canvas = $('canvas')
const scene = createGestures()
scene.on('tap', (e) => {
  const r = canvas.getBoundingClientRect()
  canvas.width = canvas.width || r.width
  canvas.height = canvas.height || r.height
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent')
  ctx.beginPath()
  ctx.arc((e.x - r.left) * (canvas.width / r.width), (e.y - r.top) * (canvas.height / r.height), 7, 0, Math.PI * 2)
  ctx.fill()
  say('canvas tap')
  return true
})
const box = canvas.getBoundingClientRect()
canvas.width = box.width
canvas.height = box.height

// ---- the air pointer
const air = createAirPointer({
  // the shield covers the page to take the real mouse: the cursor looks under it
  document: { elementFromPoint: (x, y) => document.elementsFromPoint(x, y).find((el) => el !== shield) ?? null },
  through: (el) => el === canvas,
  fallback: createVirtualPointer(scene),
  slop: 6,
})
const draw = () => {
  ring.style.transform = `translate(${air.x}px, ${air.y}px)`
  ring.classList.toggle('down', air.isDown)
}
air.on('over', ({ control }) => {
  ring.classList.toggle('control', control !== null)
  $('name').textContent = airLabel(control)
})

const moveTo = (x, y) => { ring.classList.add('on'); air.move(x, y); draw() }
const press = (button, mods) => { air.down({ button, mods }); draw() }
const release = () => { air.up(); draw() }
const modsOf = (e) => ({ shift: e.shiftKey, ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey })
const BUTTONS = ['left', 'middle', 'right']

shield.addEventListener('pointermove', (e) => moveTo(e.clientX + 160, e.clientY))
shield.addEventListener('pointerdown', (e) => {
  if (!BUTTONS[e.button]) return
  e.preventDefault()   // the real mouse must not take the focus back from what the cursor presses
  shield.setPointerCapture(e.pointerId)
  moveTo(e.clientX + 160, e.clientY)
  press(BUTTONS[e.button], modsOf(e))
})
shield.addEventListener('pointerup', release)
shield.addEventListener('pointercancel', () => { air.cancel(); draw() })
shield.addEventListener('contextmenu', (e) => e.preventDefault())
const gone = () => { air.leave(); ring.classList.remove('on'); draw() }
document.documentElement.addEventListener('mouseleave', (e) => { if (e.isTrusted) gone() })
addEventListener('blur', gone)

const ARROWS = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }
addEventListener('keydown', (e) => {
  if (ARROWS[e.key]) { moveTo(air.x + ARROWS[e.key][0], air.y + ARROWS[e.key][1]); e.preventDefault() }
  else if (e.code === 'Space') { if (!e.repeat) press('left', modsOf(e)); e.preventDefault() }
})
addEventListener('keyup', (e) => { if (e.code === 'Space') { release(); e.preventDefault() } })
