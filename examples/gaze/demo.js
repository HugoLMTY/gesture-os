// An experiment: the mouse plays the eye (with a tremor added, then filtered) and two keyboard cursors play
// the hands. No eye tracker ships with GestureOS. The recipes, their events and numbers are those of docs/gaze.md.
import { createGestures, createPointerField, createVirtualPointer, insideOf, resolveConfig } from '../../dist/index.js'

const $ = (s, root = document) => root.querySelector(s)
const stage = $('#stage')
const say = (text) => { $('#status').textContent = text }
const now = () => performance.now()
const clamp = (v, min, max) => Math.min(max, Math.max(min, v))

// Lucide icons (lucide.dev, ISC licence), as the inside of a 24 × 24 SVG.
const ICONS = {
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  hand: '<path d="M18 11V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>',
  lamp: '<path d="M12 12v6"/><path d="M4.077 10.615A1 1 0 0 0 5 12h14a1 1 0 0 0 .923-1.385l-3.077-7.384A2 2 0 0 0 15 2H9a2 2 0 0 0-1.846 1.23Z"/><path d="M8 20a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v1a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1z"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  lightbulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
  'cloud-sun': '<path d="M12 2v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="M20 12h2"/><path d="m19.07 4.93-1.41 1.41"/><path d="M15.947 12.65a4 4 0 0 0-5.925-4.128"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6"/>',
  calendar: '<path d="M8 2v3"/><path d="M16 2v3"/><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/>',
  'notebook-pen': '<path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4"/><path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z"/>',
  camera: '<path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z"/><circle cx="12" cy="13" r="3"/>',
  'chevrons-up-down': '<path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/>',
}
const icon = (name, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`
const el = (tag, cls, html = '') => Object.assign(document.createElement(tag), { className: cls, innerHTML: html })
/** Place an element drawn over the stage, from client coordinates. */
const put = (node, x, y) => {
  const r = stage.getBoundingClientRect()
  node.style.transform = `translate(${x - r.left}px, ${y - r.top}px)`
}

// ---- The simulated eye, shared by the three scenes ------------------------------------------------------------

/** One Euro filter for one axis, copied from docs/gaze.md. `t` is in milliseconds. */
function oneEuro({ minCutoff = 1, beta = 0.01, dCutoff = 1 } = {}) {
  let last = null
  const alpha = (cutoff, dt) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt))
  return (x, t) => {
    if (!last) { last = { x, dx: 0, t }; return x }
    const dt = Math.max((t - last.t) / 1000, 0.001)
    const dx = last.dx + alpha(dCutoff, dt) * ((x - last.x) / dt - last.dx)
    const out = last.x + alpha(minCutoff + beta * Math.abs(dx), dt) * (x - last.x)
    last = { x: out, dx, t }
    return out
  }
}

const eyeDot = el('div', 'eye'), eyeIcon = el('div', 'eyeicon', icon('eye')), rawDot = el('div', 'raw')
stage.append(rawDot, eyeDot, eyeIcon)

// The mouse is where the person looks. No button: an eye has none, so clicks are ignored.
let mouse = null, filters = null
stage.addEventListener('pointermove', (e) => { mouse = { x: e.clientX, y: e.clientY } })
stage.addEventListener('pointerleave', () => { mouse = null })

function sampleEye(t) {
  if (!mouse) { filters = null; return null }           // away: the next look starts afresh, with no glide from the old place
  filters ??= [oneEuro({ minCutoff: 0.35, beta: 0.004 }), oneEuro({ minCutoff: 0.35, beta: 0.004 })]
  // An eye trembles: a new jitter of up to 12 px at every frame, on top of a slow drift of a few pixels.
  const on = $('#tremor').checked
  const raw = {
    x: mouse.x + (on ? (Math.random() - 0.5) * 24 + Math.sin(t / 700) * 4 : 0),
    y: mouse.y + (on ? (Math.random() - 0.5) * 24 + Math.cos(t / 900) * 4 : 0),
  }
  const gaze = { x: filters[0](raw.x, t), y: filters[1](raw.y, t) }
  put(rawDot, raw.x, raw.y)
  put(eyeDot, gaze.x, gaze.y)
  put(eyeIcon, gaze.x, gaze.y)
  return gaze
}

const elementAt = (selector) => (x, y) => document.elementFromPoint(x, y)?.closest(selector) ?? null
/** The ring of a dwell: 0 → 1 while the eye stays, back to 0 when the press ends, whatever the reason. */
const ring = (node, e) => node.style.setProperty('--dwell', String(e.phase === 'end' ? 0 : e.progress))
const press = (o) => () => resolveConfig({ press: o }).press

// ---- Scene 1: a glance does nothing, a dwell opens ("Dwell to activate") --------------------------------------

function tilesScene() {
  const counts = { ignored: 0, opened: 0 }
  for (const [name, label] of [['music', 'Music'], ['lightbulb', 'Lights'], ['cloud-sun', 'Weather'],
    ['calendar', 'Calendar'], ['notebook-pen', 'Notes'], ['camera', 'Camera']]) {
    const tile = el('div', 'tile dwell', `${icon(name)}<span>${label}</span><small>open</small>`)
    tile.dataset.name = label
    $('#tiles .grid').append(tile)
  }

  const gestures = createGestures({ config: press({ holdMs: 800 }) })
  const targetAt = elementAt('.tile')
  const eye = createVirtualPointer(gestures, { targetAt })
  let done = null   // the tile that just opened: the eye must leave it before it can open again

  // `sticky`: the tremble is not read as a drag while the press waits. `inside`: looking away cancels it.
  gestures.on('press', (e) => ({ sticky: true, inside: insideOf(e.target, 24) }))
  gestures.on('holdProgress', (e) => ring(e.target, e))
  gestures.on('cancel', (e) => {
    if (e.reason !== 'leave') return
    $('#ignored').textContent = ++counts.ignored
    say('Glance ignored.')
  })
  gestures.on('held', (e) => {
    const on = e.target.classList.toggle('on')
    $('#opened').textContent = ++counts.opened
    say(`${on ? 'Opened' : 'Closed'} ${e.target.dataset.name}.`)
    done = e.target
    eye.up()   // release at once, so the tremble does not become a holdDrag
  })

  return {
    counts,
    frame(gaze) {
      if (!gaze) return eye.cancel()
      eye.move(gaze.x, gaze.y)
      // "Left" is judged with the same margin as `inside`, or a tremble on the edge would open it twice.
      if (done && !insideOf(done, 24)(gaze.x, gaze.y)) done = null
      if (targetAt(gaze.x, gaze.y) && !done && !eye.isDown) eye.down()
    },
    leave() { eye.cancel() },
  }
}

// ---- Scene 2: dwell, then stay still or look up and down ("Dwell, then look") ---------------------------------

function lampsScene() {
  const room = $('#lamps .room')
  const lamps = [['Floor lamp', false, 50], ['Desk lamp', true, 40], ['Ceiling', false, 70]].map(([name, on, level]) => {
    const cell = el('div', 'lampcell', `<div class="lamp dwell">${icon('chevrons-up-down', 'updown')}${icon('lamp', 'bulb')}
      <b>${name}</b><span></span></div><div class="level"><div class="bar"><i></i></div><output></output></div>`)
    room.append(cell)
    return { name, on, level, node: $('.lamp', cell), cell }
  })
  const lampOf = (node) => lamps.find((l) => l.node === node)
  const draw = (l) => {
    const shown = l.on ? Math.round(l.level) : 0
    l.node.classList.toggle('lit', l.on)
    $('.bulb', l.node).style.opacity = l.on ? 0.35 + 0.0065 * l.level : 1
    $('span', l.node).textContent = l.on ? 'On' : 'Off'
    $('i', l.cell).style.height = `${shown}%`
    $('output', l.cell).textContent = shown
  }
  lamps.forEach(draw)

  // 36 px of travel after the dwell is what separates "stayed still" from "looked up or down".
  const gestures = createGestures({ config: press({ holdMs: 800, holdDragPx: 36 }) })
  const targetAt = elementAt('.lamp')
  const eye = createVirtualPointer(gestures, { targetAt })
  let rest = { x: 0, y: 0, t: 0 }, held = false, done = null
  let heldY = 0   // where the eye was when the dwell fired: travel is measured from there

  // Until the dwell is over the eye must stay on the lamp, or a glance would toggle it 800 ms later. After it,
  // the eye is free to travel in the whole room, and looking outside cancels.
  gestures.on('press', (e) => {
    const onLamp = insideOf(e.target, 24), inRoom = insideOf(room, 0)
    return { sticky: true, inside: (x, y) => (held ? inRoom : onLamp)(x, y) }
  })
  gestures.on('holdProgress', (e) => ring(e.target, e))
  const release = (node) => { held = false; node.classList.remove('held') }
  gestures.on('held', (e) => {
    held = true
    heldY = e.y
    rest = { ...rest, t: now() }
    e.target.classList.add('held')
    say(`Holding the ${lampOf(e.target).name}: stay still to switch it, or look up or down.`)
  })
  gestures.on('cancel', (e) => release(e.target))
  gestures.on('hold', (e) => {
    const l = lampOf(e.target)
    l.on = !l.on
    if (l.on && l.level < 1) l.level = 60
    draw(l)
    release(e.target)
    say(`${l.name} switched ${l.on ? 'on' : 'off'}.`)
    return true
  })
  let before = null   // the lamp as it was when the drag began, for a cancel
  gestures.on('holdDrag', (e) => {
    const l = lampOf(e.target)
    if (e.phase === 'start') before = { on: l.on, level: l.level }
    if (e.cancelled) {
      Object.assign(l, before)
      say(`Cancelled: ${l.name} is back to ${l.on ? `${Math.round(l.level)} %` : 'off'}.`)
    } else {
      // 3 px of travel for one percent, up is brighter. Not `e.dy`: that counts from where the press began, which
      // for an eye is wherever it first touched the lamp on its way in.
      l.level = clamp((before.on ? before.level : 0) - (e.y - heldY) / 3, 0, 100)
      l.on = l.level > 0
      say(`${l.name} at ${Math.round(l.level)} %.`)
    }
    draw(l)
    if (e.phase === 'end') release(e.target)
    return true
  })

  return {
    lamps,
    frame(gaze) {
      if (!gaze) return eye.cancel()
      const t = now()
      eye.move(gaze.x, gaze.y)
      // An eye cannot let go of a button, so the release is a rule: half a second within 24 px.
      if (Math.hypot(gaze.x - rest.x, gaze.y - rest.y) > 24) rest = { x: gaze.x, y: gaze.y, t }
      if (done && !insideOf(done, 24)(gaze.x, gaze.y)) done = null
      const target = targetAt(gaze.x, gaze.y)
      if (target && !done && !eye.isDown) { held = false; eye.down() }
      else if (eye.isDown && held && t - rest.t >= 500) { done = lamps.find((l) => l.node.classList.contains('held'))?.node; held = false; eye.up() }
    },
    leave() { eye.cancel() },
  }
}

// ---- Scene 3: the eye chooses, the hands act ("An eye and two hands") -----------------------------------------

// The map in its own units, around its centre.
const PINS = [['Harbour', -390, 110], ['Bridge', -90, -40], ['Museum', 170, -170], ['Market', 130, 130], ['Station', 420, 10]]
  .map(([name, x, y]) => ({ name, x, y }))
const RIVER = [[-900, -190], [-520, -100], [-250, -90], [-60, -20], [20, 120], [260, 250], [900, 280]]
const STREETS = [
  [[-800, 120], [-390, 110], [-90, -40], [170, -170], [500, -260]],
  [[-500, -350], [-300, -40], [-390, 110], [-330, 420]],
  [[-90, -40], [130, 130], [420, 10], [800, -80]],
  [[170, -170], [130, 130], [90, 450]],
  [[-600, 260], [-100, 230], [130, 130]],
  [[300, -420], [420, 10], [520, 420]],
]

function mapScene() {
  const canvas = $('#map canvas'), ctx = canvas.getContext('2d'), card = $('#map .card')
  const view = { x: 0, y: 0, zoom: 1, rot: 0 }   // offset from the stage's centre in px, zoom, rotation in radians
  const turn = (x, y, a) => ({ x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) })
  const centre = () => {
    const r = stage.getBoundingClientRect()
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  }
  /** Where a pin's point is on screen (client coordinates). */
  const screenOf = (pin) => {
    const c = centre(), p = turn(pin.x * view.zoom, pin.y * view.zoom, view.rot)
    return { x: c.x + view.x + p.x, y: c.y + view.y + p.y }
  }
  // The icon stands above its point, hence the -16. The radius is generous: an eye is imprecise.
  const distanceTo = (pin, x, y) => { const s = screenOf(pin); return Math.hypot(x - s.x, y - s.y + 16) }
  const pinAt = (x, y) => PINS.find((pin) => distanceTo(pin, x, y) <= 36)
  const targetAt = (x, y) => { const pin = pinAt(x, y); return pin ? { pin } : { map: true } }

  const field = createPointerField({ targetAt })
  let selected = null
  const select = (pin, who) => { selected = pin; card.textContent = pin.name; say(`${who} selected ${pin.name}.`) }
  const nameOf = (actor) => (actor === 'eye' ? 'The eye' : `The ${actor} hand`)

  let eyeOn = null, rest = { x: 0, y: 0, t: 0 }, held = false, done = false
  field.on('press', (e) => {
    if (e.actor !== 'eye') return   // the hands keep the ordinary press: a pinch is their button
    eyeOn = e.target
    const { pin } = e.target, x0 = e.x, y0 = e.y
    // The dwell only counts while the eye stays where it began: on its pin, or within 48 px on the bare map.
    // Without this, a glance would still select 800 ms later. Once held, the eye may go and look aside.
    const inside = (x, y) => held || (pin ? distanceTo(pin, x, y) <= 60 : Math.hypot(x - x0, y - y0) <= 48 && !pinAt(x, y))
    return { sticky: true, holdMs: 800, inside }
  })
  field.on('holdProgress', (e) => { if (e.actor === 'eye') ring(eyeDot, e) })
  field.on('held', (e) => {
    const { pin } = e.target
    if (e.actor !== 'eye') { if (pin) select(pin, nameOf(e.actor)); return }
    held = true
    heldAt = { x: e.x, y: e.y }
    rest = { ...rest, t: now() }
    if (pin) { select(pin, 'The eye'); done = true; field.up('eye') }   // the eye chooses
    else say('The eye holds the map: look aside to make it glide.')
  })
  field.on('tap', (e) => { if (e.actor !== 'eye' && e.target.pin) select(e.target.pin, nameOf(e.actor)) })
  field.on('cancel', (e) => { if (e.actor === 'eye') held = false })

  const carrying = new Set()   // hands whose held press is moving the map
  let twoHanded = false, glide = null
  let heldAt = { x: 0, y: 0 }   // where the eye was when its dwell fired: the centre of the joystick
  const last = {}              // per hand, the drag travel already applied
  field.on('holdDrag', (e) => {
    if (e.actor === 'eye') {   // dwelled on the map, then looked aside
      if (e.phase === 'end') { glide = null; held = false; return true }
      // A dead zone: the field's drag starts after 5 px, which the tremble alone exceeds.
      const x = e.x - heldAt.x, y = e.y - heldAt.y
      glide = Math.hypot(x, y) > 36 ? { x, y } : null
      return true
    }
    if (e.phase === 'start') {   // a hand pinched, held, and now carries the map
      carrying.add(e.actor)
      last[e.actor] = { x: 0, y: 0 }
      if (eyeOn?.map) field.cancel('eye')   // the eye lets go of the map
      say(`The ${e.actor} hand carries the map.`)
    }
    // Applied as increments, so that a second hand joining or leaving never makes the map jump.
    if (!twoHanded) { view.x += e.dx - last[e.actor].x; view.y += e.dy - last[e.actor].y }
    last[e.actor] = { x: e.dx, y: e.dy }
    if (e.phase === 'end') carrying.delete(e.actor)
    return true
  })

  // The two hands: held keys give a direction, the action key is the pinch.
  const hands = [
    { actor: 'left', color: '#5ad151', at: 0.2, keys: { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', act: 'Space' } },
    { actor: 'right', color: '#57c0f3', at: 0.8, keys: { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', act: 'Enter' } },
  ]
  for (const h of hands) {
    h.node = el('div', 'hand', `${icon('hand')}<small>${h.actor}</small>`)
    h.node.style.setProperty('--c', h.color)
    $('#map').append(h.node)
  }
  const down = new Set()
  const HAND_KEYS = new Set(hands.flatMap((h) => Object.values(h.keys)))
  addEventListener('keydown', (e) => {
    // Only while the map is shown and no control has the focus, so that the page stays usable with a keyboard.
    if ($('#map').hidden || !HAND_KEYS.has(e.code) || e.target.closest?.('button, input')) return
    if (e.ctrlKey || e.metaKey || e.altKey) return
    down.add(e.code)
    e.preventDefault()
  })
  addEventListener('keyup', (e) => down.delete(e.code))
  addEventListener('blur', () => down.clear())

  /** Two pinched hands hold the map between two points: their spread zooms it, their angle turns it. */
  let pair = null
  function holdBetween(a, b) {
    const next = {
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      spread: Math.hypot(b.x - a.x, b.y - a.y),
      angle: Math.atan2(b.y - a.y, b.x - a.x),
    }
    if (pair && pair.spread > 30 && next.spread > 30) {   // hands almost touching give no usable angle
      const zoom = clamp(view.zoom * (next.spread / pair.spread), 0.5, 3)
      const k = zoom / view.zoom, angle = next.angle - pair.angle
      const c = centre()
      // The map point that was under the old midpoint goes under the new one.
      const p = turn((view.x - (pair.mid.x - c.x)) * k, (view.y - (pair.mid.y - c.y)) * k, angle)
      view.x = next.mid.x - c.x + p.x
      view.y = next.mid.y - c.y + p.y
      view.zoom = zoom
      view.rot += angle
      say(`Two hands: zoom ${view.zoom.toFixed(2)}, turned ${Math.round((view.rot * 180) / Math.PI)}°.`)
    }
    pair = next
  }

  const PIN = new Path2D('M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0')
  function draw() {
    const r = stage.getBoundingClientRect(), dpr = devicePixelRatio || 1
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr)
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, r.width, r.height)
    ctx.save()
    ctx.translate(r.width / 2 + view.x, r.height / 2 + view.y)
    ctx.rotate(view.rot)
    ctx.scale(view.zoom, view.zoom)
    ctx.lineCap = ctx.lineJoin = 'round'
    const line = (points, width, color) => {
      ctx.beginPath()
      for (const [x, y] of points) ctx.lineTo(x, y)
      ctx.lineWidth = width
      ctx.strokeStyle = color
      ctx.stroke()
    }
    for (let v = -1200; v <= 1200; v += 100) {
      line([[v, -1200], [v, 1200]], 1, 'rgb(255 255 255 / .06)')
      line([[-1200, v], [1200, v]], 1, 'rgb(255 255 255 / .06)')
    }
    line(RIVER, 46, 'rgb(87 192 243 / .22)')
    for (const street of STREETS) line(street, 7, 'rgb(255 255 255 / .14)')
    ctx.restore()

    // Pins and names are drawn upright at a constant size, whatever the map does under them.
    ctx.font = '13px system-ui, sans-serif'
    ctx.textAlign = 'center'
    for (const pin of PINS) {
      const s = screenOf(pin), x = s.x - r.left, y = s.y - r.top, on = pin === selected
      ctx.save()
      ctx.translate(x - 18, y - 33)
      ctx.scale(1.5, 1.5)
      ctx.lineWidth = 2
      ctx.strokeStyle = on ? '#fff' : '#f0b45e'
      ctx.fillStyle = on ? '#3d6be5' : '#12161f'
      ctx.fill(PIN)
      ctx.stroke(PIN)
      ctx.beginPath()
      ctx.arc(12, 10, 3, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
      ctx.fillStyle = '#e8ecf4'
      ctx.fillText(pin.name, x, y + 16)
    }
    if (selected) {
      const s = screenOf(selected)
      card.style.transform = `translate(${s.x - r.left + 24}px, ${s.y - r.top - 46}px)`
    }
    card.classList.toggle('on', !!selected)
  }

  let lastFrame = 0
  return {
    view,
    get selected() { return selected?.name ?? null },
    screenOf: (name) => screenOf(PINS.find((p) => p.name === name)),
    frame(gaze) {
      const t = now(), dt = Math.min(0.05, (t - lastFrame) / 1000)
      lastFrame = t
      const r = stage.getBoundingClientRect()
      for (const h of hands) {
        h.x ??= r.width * h.at
        h.y ??= r.height * 0.82
        const axis = (plus, minus) => (down.has(h.keys[plus]) ? 1 : 0) - (down.has(h.keys[minus]) ? 1 : 0)
        h.x = clamp(h.x + axis('right', 'left') * 420 * dt, 0, r.width)
        h.y = clamp(h.y + axis('down', 'up') * 420 * dt, 0, r.height)
      }
      twoHanded = hands.every((h) => down.has(h.keys.act))
      // The eye has no `down` here: its press is decided below. Absent from the list (away), it is removed.
      field.sync([
        ...(gaze ? [{ actor: 'eye', x: gaze.x, y: gaze.y }] : []),
        ...hands.map((h) => ({ actor: h.actor, x: r.left + h.x, y: r.top + h.y, down: down.has(h.keys.act) })),
      ])
      const pointers = field.pointers()
      if (twoHanded) holdBetween(...hands.map((h) => pointers.find((p) => p.actor === h.actor)))
      else pair = null

      // While a hand carries the map the eye no longer moves it, but it still selects pins.
      const busy = carrying.size > 0 || twoHanded
      if (busy && eyeOn?.map) field.cancel('eye')
      if (gaze) {
        if (Math.hypot(gaze.x - rest.x, gaze.y - rest.y) > 24) { rest = { x: gaze.x, y: gaze.y, t }; done = false }
        const eye = field.pointers().find((p) => p.actor === 'eye')
        const onPin = pinAt(gaze.x, gaze.y)
        if (!eye.isDown && !done && (onPin || !busy)) { held = false; field.down('eye') }
        // A longer rest than for a lamp, so that the map has time to travel.
        else if (eye.isDown && held && t - rest.t >= 1200) { held = false; done = true; field.up('eye') }
      }
      if (glide) {   // a joystick: the further from where the dwell started, the faster
        view.x += clamp(glide.x * 1.5, -500, 500) * dt
        view.y += clamp(glide.y * 1.5, -500, 500) * dt
      }
      for (const h of hands) {
        h.node.style.transform = `translate(${h.x}px, ${h.y}px)`
        h.node.classList.toggle('down', down.has(h.keys.act))
      }
      draw()
    },
    get gliding() { return !!glide },
    leave() { down.clear(); field.sync([]); pair = null; glide = null },
  }
}

// ---- Tabs and the frame loop: only the scene that is shown runs -----------------------------------------------

const scenes = { tiles: tilesScene(), lamps: lampsScene(), map: mapScene() }
const HOWTO = {
  tiles: 'Rest the eye on a tile until its ring is full to open it. A glance that passes over does nothing, and you have to look away before the same tile can act again.',
  lamps: 'Dwell on a lamp until the ring is full, then keep still to switch it, or look up or down to change its level. Looking outside the room cancels.',
  map: 'Eye: the mouse (dwell on a pin, or dwell on the map and then look aside). Left hand: W A S D, and Space pinches. Right hand: the arrows, and Enter pinches.',
}
let tab = 'tiles'
function show(name) {
  if (name !== tab) scenes[tab].leave()
  tab = name
  for (const b of document.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed', String(b.dataset.tab === tab))
  for (const s of document.querySelectorAll('.scene')) s.hidden = s.id !== tab
  eyeDot.style.removeProperty('--dwell')
  $('#howto').textContent = HOWTO[tab]
}
// Blurred after a click, so that Space and Enter go to the hands instead of pressing the control again.
for (const b of document.querySelectorAll('[data-tab]')) b.addEventListener('click', () => { show(b.dataset.tab); b.blur() })
for (const box of document.querySelectorAll('input')) box.addEventListener('click', (e) => { if (e.detail) box.blur() })
show(tab)

function frame(t) {
  const gaze = sampleEye(t)
  for (const dot of [eyeDot, eyeIcon]) dot.classList.toggle('shown', !!gaze)
  rawDot.classList.toggle('shown', !!gaze && $('#showraw').checked)
  scenes[tab].frame(gaze)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

// Read-only hooks for automated checks: counters, lamp levels, map view and selection.
window.__gaze = { tiles: scenes.tiles, lamps: scenes.lamps.lamps, map: scenes.map }
