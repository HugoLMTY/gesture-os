// A free page: windows of applications that you move, stick to each other, resize and maximise, on a desktop, a tablet, a
// phone and a wall. `createSpace` is the controller, `createSpaceStage` draws it; the page below owns the document
// (`commit` -> `setPage`, kept in localStorage) and the look (the frame of a window, the drawer of the phone).
import { createApps, elementBox } from '../../dist/apps/index.js'
import { createPointerField } from '../../dist/index.js'
import { createPanels } from '../../dist/panels/index.js'
import {
  createSpace, createSpaceStage, connectSpaceField, spaceTargetAt, hasOwnLayout, SPACE_PROFILES,
} from '../../dist/space/index.js'

const $ = (id) => document.getElementById(id)
const screen = $('screen')
const host = $('space')

// ---- Lucide icons (24 x 24, stroke = currentColor), copied inline: the example has no bundler and loads nothing.
const LUCIDE = {
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  'maximize-2': '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" x2="14" y1="3" y2="10"/><line x1="3" x2="10" y1="21" y2="14"/>',
  'minimize-2': '<polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" x2="21" y1="10" y2="3"/><line x1="3" x2="10" y1="21" y2="14"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  monitor: '<rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/>',
  tablet: '<rect width="16" height="20" x="4" y="2" rx="2" ry="2"/><line x1="12" x2="12.01" y1="18" y2="18"/>',
  smartphone: '<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>',
  tv: '<rect width="20" height="15" x="2" y="7" rx="2" ry="2"/><polyline points="17 2 12 7 7 2"/>',
  layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  hash: '<line x1="4" x2="20" y1="9" y2="9"/><line x1="4" x2="20" y1="15" y2="15"/><line x1="10" x2="8" y1="3" y2="21"/><line x1="16" x2="14" y1="3" y2="21"/>',
  'sticky-note': '<path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z"/><path d="M15 3v6h6"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
  'mouse-pointer-2': '<path d="M4.037 4.688a.495.495 0 0 1 .651-.651l16 6.5a.5.5 0 0 1-.063.947l-6.124 1.58a2 2 0 0 0-1.438 1.435l-1.579 6.126a.5.5 0 0 1-.947.063z"/>',
  'rotate-ccw': '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  'layout-grid': '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
  move: '<polyline points="5 9 2 12 5 15"/><polyline points="9 5 12 2 15 5"/><polyline points="15 19 12 22 9 19"/><polyline points="19 9 22 12 19 15"/><line x1="2" x2="22" y1="12" y2="12"/><line x1="12" x2="12" y1="2" y2="22"/>',
  'chevron-up': '<path d="m18 15-6-6-6 6"/>',
  'grip-vertical': '<circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>',
  'panel-top': '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/>',
  'rotate-cw': '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
}
const icon = (name) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${LUCIDE[name]}</svg>`
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

// ---- the applications
const apps = createApps({ box: elementBox })

apps.register({
  id: 'clock', name: 'Clock', icon: 'clock',
  sizes: { min: { width: 200, height: 140 }, initial: { width: 340, height: 220 } },
  mount(el) {
    el.innerHTML = '<div class="app clock"><div class="time"></div><div class="note"></div></div>'
    const time = el.querySelector('.time')
    const note = el.querySelector('.note')
    let timer = 0
    const draw = () => { time.textContent = new Date().toLocaleTimeString([], { hour12: false }) }
    const run = () => { draw(); note.textContent = 'running'; clearInterval(timer); timer = setInterval(draw, 250) }
    const stop = () => { clearInterval(timer); timer = 0; note.textContent = 'paused' }
    run()
    return { pause: stop, resume: run, unmount() { clearInterval(timer); el.textContent = '' } }
  },
})

apps.register({
  id: 'counter', name: 'Counter', icon: 'hash',
  sizes: { min: { width: 180, height: 140 }, initial: { width: 300, height: 220 } },
  mount(el, ctx) {
    let n = ctx.state?.n ?? 0
    // The buttons are a zone of the application's layout, "dock": drawn in the window, or, once the user drags its handle out
    // of the window, in the element the page gives (`ctx.place('dock')`). The application moves the same node between the two.
    el.innerHTML = `<div class="app counter"><div class="count"></div><div class="note">${ctx.state?.n !== undefined ? 'restored' : ''}</div><div class="slot"></div></div>`
    const out = el.querySelector('.count')
    const slot = el.querySelector('.slot')
    const dock = document.createElement('div')
    dock.className = 'dock'
    dock.innerHTML =
      `<button type="button" class="grip" aria-label="Drag the buttons out of the window" title="Drag out of the window">${icon('grip-vertical')}</button>` +
      `<button type="button" data-d="-1" aria-label="Minus one">${icon('minus')}</button>` +
      `<button type="button" data-d="1" aria-label="Plus one">${icon('plus')}</button>` +
      `<button type="button" data-d="0" aria-label="Back to zero">${icon('rotate-cw')}</button>`
    slot.append(dock)
    const draw = () => { out.textContent = String(n) }
    const onClick = (e) => { const b = e.target.closest('button[data-d]'); if (b) { const d = Number(b.dataset.d); n = d === 0 ? 0 : n + d; draw(); save() } }
    dock.addEventListener('click', onClick)
    const place = ctx.place('dock')
    const arrange = () => {
      const target = place.el ?? slot
      if (dock.parentNode !== target) target.append(dock)
      dock.toggleAttribute('data-out', place.out)
      const grip = dock.querySelector('.grip')
      grip.disabled = !place.out && !place.can()
    }
    const offPlace = place.on(arrange)
    // A press on the handle hands the zone to the page, which carries it with this pointer (it also brings it back, nearer than 16 px).
    const onGrip = (e) => {
      if (e.button !== 0 || place.out || !place.can()) return
      e.stopPropagation()
      place.grab({ at: { x: e.clientX, y: e.clientY }, rect: (() => { const r = dock.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height } })(), pointerId: e.pointerId })
    }
    dock.querySelector('.grip').addEventListener('pointerdown', onGrip)
    arrange()
    draw()

    // A floating panel of this window: pulled by its bar past the edge of the window, it becomes an element of the page (the zone
    // "panel:inspector"), where it goes on working; pulled back over the window it comes home. `createPanels({ place })` is all it needs.
    const panels = createPanels({ place: ctx.place, autosave: false })
    if (ctx.state?.panels) panels.restore(ctx.state.panels)
    const inspector = panels.define({ id: 'inspector', width: 188, place: 'page', defaultPosition: { anchor: 'top-left', x: 10, y: 10 } })
    const panel = document.createElement('section')
    panel.className = 'inspector'
    panel.innerHTML =
      `<header class="ibar">${icon('panel-top')}<span class="ititle">Inspector</span><span class="istate"></span></header>` +
      `<div class="ibody"><p class="iline">Counter window</p><p class="iline iwhere"></p><button type="button" class="icount"></button></div>`
    el.append(panel)
    let taps = 0
    const tapButton = panel.querySelector('.icount')
    const drawTaps = () => { tapButton.textContent = `Pressed ${taps}`; tapButton.setAttribute('aria-label', `Pressed ${taps} times, press to count`) }
    tapButton.addEventListener('click', () => { taps += 1; drawTaps() })
    drawTaps()
    const where = panel.querySelector('.iwhere')
    const istate = panel.querySelector('.istate')
    const drawWhere = (s) => { where.textContent = s.out ? 'On the page' : 'In the window'; istate.textContent = s.out ? 'out' : '' }
    drawWhere(inspector.state)
    inspector.on('change', drawWhere)
    const unmountPanel = inspector.mount({ root: panel, bar: panel.querySelector('.ibar') })

    return {
      snapshot: () => ({ n, panels: panels.snapshot() }),
      unmount() { offPlace(); unmountPanel(); panels.destroy(); panel.remove(); dock.remove(); el.textContent = '' },
    }
  },
})

apps.register({
  id: 'notes', name: 'Notes', icon: 'sticky-note',
  sizes: { min: { width: 200, height: 140 }, initial: { width: 320, height: 240 }, max: { width: 900, height: 700 } },
  mount(el, ctx) {
    el.innerHTML = '<div class="app notes"><textarea aria-label="Notes" placeholder="Write here"></textarea></div>'
    const area = el.querySelector('textarea')
    area.value = ctx.state?.text ?? ''
    return { snapshot: () => ({ text: area.value }), unmount() { el.textContent = '' } }
  },
})

apps.register({
  id: 'sky', name: 'Sky', icon: 'cloud', gl: true,
  sizes: { min: { width: 220, height: 160 }, initial: { width: 360, height: 240 } },
  mount(el) {
    el.innerHTML = '<div class="app sky"><canvas></canvas></div>'
    const canvas = el.querySelector('canvas')
    const g = canvas.getContext('2d')
    let raf = 0
    let t0 = performance.now()
    const size = () => {
      const w = Math.max(1, el.clientWidth)
      const h = Math.max(1, el.clientHeight)
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    }
    const paint = (t) => {
      size()
      const w = canvas.width
      const h = canvas.height
      const k = reduced ? 0 : (t - t0) / 1000
      const grad = g.createLinearGradient(0, 0, 0, h)
      grad.addColorStop(0, '#3b2a78'); grad.addColorStop(0.6, '#c2603a'); grad.addColorStop(1, '#f2b45a')
      g.fillStyle = grad; g.fillRect(0, 0, w, h)
      g.fillStyle = 'rgb(255 255 255 / .55)'
      for (let i = 0; i < 5; i++) {
        const x = ((i * 0.27 + k * 0.03 * (1 + i * 0.3)) % 1.4 - 0.2) * w
        const y = h * (0.15 + i * 0.12)
        const r = Math.min(w, h) * (0.07 + (i % 3) * 0.02)
        g.beginPath(); g.ellipse(x, y, r * 2.2, r, 0, 0, Math.PI * 2); g.fill()
      }
    }
    const loop = (t) => { paint(t); raf = requestAnimationFrame(loop) }
    const run = () => { cancelAnimationFrame(raf); t0 = performance.now(); if (reduced) paint(t0); else raf = requestAnimationFrame(loop) }
    const stop = () => { cancelAnimationFrame(raf); raf = 0 }
    run()
    return {
      pause: stop,
      resume: run,
      resize() { paint(performance.now()) },
      thumbnail() {
        const small = document.createElement('canvas')
        small.width = 160; small.height = 100
        small.getContext('2d').drawImage(canvas, 0, 0, 160, 100)
        return small.toDataURL('image/jpeg', 0.6)
      },
      unmount() { stop(); el.textContent = '' },
    }
  },
})

const APP_ORDER = ['clock', 'counter', 'notes', 'sky']
const nameOf = (id) => apps.get(id)?.name ?? id

// ---- the document: a controlled page, kept in localStorage with the states of the windows
const KEY = 'gestureos.space.demo.v1'
const stored = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null } })()
const PROFILES = ['desktop', 'tablet', 'phone', 'wall']
let profileId = stored && PROFILES.includes(stored.profile) ? stored.profile : 'desktop'
screen.dataset.profile = profileId

/** Three windows, one stuck to the side of another (an `element` anchor), and a control of the page at the bottom centre of the view (centred for real by `centerPages`, once its width is measured). */
function startPage() {
  const w = host.clientWidth || 1200
  return {
    v: 1,
    elements: [
      { id: 'clock', kind: 'window', app: 'clock', width: 340, height: 220, at: { to: 'page', corner: 'top-left', x: 40, y: 40 } },
      { id: 'counter', kind: 'window', app: 'counter', width: 300, height: 220, at: { to: 'element', id: 'clock', side: 'right', align: 'start', gap: 8, offset: 0 } },
      { id: 'notes', kind: 'window', app: 'notes', width: 420, height: 280, at: { to: 'page', corner: 'top-left', x: 40, y: 300 } },
      { id: 'pages', kind: 'control', control: 'pages', width: null, height: null, at: { to: 'view', corner: 'bottom-left', x: Math.max(8, Math.round(w / 2 - 70)), y: 16 } },
    ],
  }
}

// Bands of the view the page keeps for itself (`insets`): the windows of the automatic layouts and a maximised window stop at them.
// Tablet: a bottom band for the "N windows" control, so it never covers a tile. Phone: the row of the drawer's handle.
const INSETS = { tablet: { bottom: 56 }, phone: { bottom: 28 } }
const PAGES_H = 32
/** Where the "N windows" control sits above the bottom of the view: in the middle of the tablet's band, above the handle's row on a phone. */
const pagesY = (id) => (id === 'tablet' ? Math.round((INSETS.tablet.bottom - PAGES_H) / 2) : id === 'phone' ? INSETS.phone.bottom + 16 : 16)

const space = createSpace({
  page: stored?.page ?? startPage(),
  insets: INSETS[profileId],
  states: stored?.states,
  profile: profileId,
  view: { width: host.clientWidth, height: host.clientHeight },
  apps,
})

function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ page: space.page, states: space.snapshot().states, profile: profileId })) } catch { /* private mode */ }
}
// The model has no centre anchor: the page re-places the control by its measured width whenever the view or the control changes
// size. It is the host's own placement (an ordinary `setPage`, not a commit, not saved on its own), and it stops once the user drags
// the control somewhere else. A pass that finds the control already centred does nothing, so it never loops.
let pagesMoved = false
function centerPages() {
  if (pagesMoved) return
  const r = space.rectOf('pages')
  const view = space.view
  if (!r || !(r.width > 0) || !(view.width > 0)) return
  const el = space.page.elements.find((x) => x.id === 'pages')
  if (!el || el.at.to !== 'view' || el.at.corner !== 'bottom-left') return
  const x = Math.max(0, Math.round((view.width - r.width) / 2))
  const y = pagesY(profileId)
  if (el.at.x === x && el.at.y === y) return
  space.setPage({ ...space.page, elements: space.page.elements.map((x2) => (x2.id === 'pages' ? { ...x2, at: { ...el.at, x, y } } : x2)) })
}
space.on('commit', (e) => { if (e.id === 'pages' && e.reason === 'move') pagesMoved = true; last.commit = `${e.reason}${e.id ? ` ${e.id}` : ''}`; space.setPage(e.page); save(); status() })
addEventListener('pagehide', save)
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save() })

// ---- the frame of a window, drawn by the page
const frontId = (() => {
  let seen = null
  let id = null
  return () => {
    const r = space.resolved
    if (r !== seen) {
      seen = r
      id = null
      let best = -1
      for (const p of r.elements) if (p.element.kind === 'window' && p.shown && p.order > best) { best = p.order; id = p.id }
    }
    return id
  }
})()

const stage = createSpaceStage(host, space, {
  frame(node, placed) {
    const e = placed.element
    if (e.kind === 'control') {
      node.className = 'pill'
      node.innerHTML = `${icon('layers')}<span class="label"></span>`
      return node
    }
    if (e.kind === 'zone') {
      // A zone taken out of its window: the page draws a frame (a handle to move it, and the highlight while it can go home) and gives the body to the application.
      node.className = 'zonebox'
      node.innerHTML = `<span class="zgrip" data-gos-handle title="Drag; within 16 px of its window it goes home (Alt: never)">${icon('grip-vertical')}</span><div class="zbody"></div>`
      return node.querySelector('.zbody')
    }
    if (e.kind !== 'window') return node
    const app = apps.get(e.app)
    node.innerHTML =
      `<div class="bar">${icon(app?.icon ?? 'layers')}<span class="title">${esc(app?.name ?? e.app)}</span><span class="chip" hidden></span>` +
      `<button type="button" data-act="max" data-gos-no-grab aria-label="Maximise">${icon('maximize-2')}</button>` +
      `<button type="button" data-act="close" data-gos-no-grab aria-label="Close">${icon('x')}</button></div>` +
      `<div class="body"></div>` +
      `<div class="away">${icon(app?.icon ?? 'layers')}<span>${esc(app?.name ?? e.app)}</span></div>`
    node.querySelector('[data-act="max"]').addEventListener('click', () => space.max(placed.id))
    node.querySelector('[data-act="close"]').addEventListener('click', () => space.close(placed.id))
    return node.querySelector('.body')
  },
  update(node, placed) {
    const e = placed.element
    if (e.kind === 'control') {
      const label = node.querySelector('.label')
      const n = space.page.elements.filter((x) => x.kind === 'window').length
      const text = `${n} window${n === 1 ? '' : 's'}`
      if (label && label.textContent !== text) label.textContent = text
      return
    }
    if (e.kind !== 'window') return
    const front = frontId() === placed.id
    if (front !== node.hasAttribute('data-front')) node.toggleAttribute('data-front', front)
    const mount = space.mountOf(placed.id)
    const chip = node.querySelector('.chip')
    const text = mount === 'frozen' ? 'paused' : mount === 'unmounted' ? 'suspended' : ''
    if (chip.textContent !== text) { chip.textContent = text; chip.hidden = text === '' }
    const max = node.querySelector('[data-act="max"]')
    const want = e.max === true ? 'minimize-2' : 'maximize-2'
    if (max.dataset.icon !== want) { max.dataset.icon = want; max.innerHTML = icon(want); max.setAttribute('aria-label', e.max === true ? 'Restore' : 'Maximise') }
  },
})

// ---- the toolbar
const last = { commit: '—', refused: '' }
const REASONS = {
  unknown: 'there is no such element',
  hidden: 'it is not shown',
  edit: 'this screen does not allow it',
  profile: 'the layout is automatic here: choose Own layout first',
  max: 'a maximised window cannot be moved',
  busy: 'another pointer holds it',
  full: 'the page is full',
  invalid: 'not a valid request',
  destroyed: 'closed',
}
space.on('refused', (e) => { last.refused = `${e.what} ${e.id}: ${REASONS[e.reason] ?? e.reason}`; status() })

const button = (parent, html, label, onClick, pressed) => {
  const b = document.createElement('button')
  b.type = 'button'
  b.innerHTML = html + (label ? `<span>${esc(label)}</span>` : '')
  if (pressed !== undefined) b.setAttribute('aria-pressed', 'false')
  b.addEventListener('click', onClick)
  parent.append(b)
  return b
}

const PROFILE_ICONS = { desktop: 'monitor', tablet: 'tablet', phone: 'smartphone', wall: 'tv' }
const LABELS = { desktop: 'Desktop', tablet: 'Tablet', phone: 'Phone', wall: 'Wall' }
const profileButtons = {}
for (const id of PROFILES) {
  profileButtons[id] = button($('profiles'), icon(PROFILE_ICONS[id]), LABELS[id], () => setProfile(id), false)
}
function setProfile(id) {
  profileId = id
  screen.dataset.profile = id
  space.setProfile(id)
  space.setInsets(INSETS[id] ?? {})
  centerPages()
  closeDrawer()
  save()
  status()
}

for (const id of APP_ORDER) {
  const b = button($('opens'), icon(apps.get(id).icon), apps.get(id).name, () => { space.open(id) })
  b.setAttribute('aria-label', `Open ${apps.get(id).name}`)
}

const autoButton = button($('layout'), icon('layout-grid'), 'Auto', () => { space.autoLayout() }, false)
const ownButton = button($('layout'), icon('move'), 'Own layout', () => { space.ownLayout() }, false)
const overlapButton = button($('actions'), icon('layers'), 'Overlap', () => {
  const next = { ...space.page }
  if (space.page.overlap === false) delete next.overlap
  else next.overlap = false
  space.propose(next)
}, true)
button($('actions'), icon('rotate-ccw'), 'Reset', () => {
  localStorage.removeItem(KEY)
  const next = startPage()
  pagesMoved = false
  space.setPage(next)
  centerPages()
  save()
  status()
})
const handButton = button($('actions'), icon('mouse-pointer-2'), 'Second hand', () => { secondHand() })

function refreshToolbar() {
  for (const id of PROFILES) profileButtons[id].setAttribute('aria-pressed', String(id === profileId))
  const own = hasOwnLayout(space.page, space.profile.id)
  ownButton.setAttribute('aria-pressed', String(own))
  autoButton.setAttribute('aria-pressed', String(!own))
  overlapButton.setAttribute('aria-pressed', String(space.page.overlap !== false))
  overlapButton.title = space.page.overlap === false ? 'Windows never cover each other' : 'Windows may cover each other'
}

function status() {
  refreshToolbar()
  const b = space.budget
  const mounted = `${b.animated.length} animated · ${b.frozen.length} paused · ${b.unmounted.length} suspended`
  const p = space.profile
  const info = `${p.id} (${p.windows}, up to ${p.animated} animated / ${p.mounted} mounted${p.contexts !== undefined ? `, ${p.contexts} GL` : ''})`
  $('status').innerHTML = `${esc(info)}\n${esc(mounted)} · last change: ${esc(last.commit)}${last.refused ? ` · <em>refused: ${esc(last.refused)}</em>` : ''}`
}
for (const t of ['budget', 'page', 'layout', 'embeds']) space.on(t, () => { if (t !== 'layout') status() })

// ---- the phone's drawer
const drawer = $('drawer')
const handle = $('drawer-handle')
handle.innerHTML = icon('chevron-up')
const list = $('drawer-list')
function closeDrawer() { drawer.removeAttribute('data-open'); handle.setAttribute('aria-expanded', 'false') }
handle.addEventListener('click', () => {
  const open = drawer.toggleAttribute('data-open')
  handle.setAttribute('aria-expanded', String(open))
})
let drawerKey = ''
function drawList() {
  const wins = space.page.elements.filter((e) => e.kind === 'window')
  const front = frontId()
  const key = wins.map((w) => `${w.id}:${w.app}:${w.id === front}`).join('|')
  if (key === drawerKey) return
  drawerKey = key
  list.innerHTML = ''
  for (const w of [...wins].reverse()) {
    const li = document.createElement('li')
    const b = document.createElement('button')
    b.type = 'button'
    b.innerHTML = `${icon(apps.get(w.app)?.icon ?? 'layers')}<span>${esc(nameOf(w.app))}</span><small>${esc(w.id)}</small>`
    if (w.id === front) b.setAttribute('aria-current', 'true')
    b.addEventListener('click', () => { space.raise(w.id); closeDrawer() })
    li.append(b)
    list.append(li)
  }
}
for (const t of ['page', 'layout']) space.on(t, drawList)

// ---- a second hand: another pointer, driven by an actor, moves a window while the mouse moves another one
let hand = null
const ghost = $('ghost')
ghost.innerHTML = `${icon('mouse-pointer-2')}<small>Second hand</small>`
function secondHand() {
  if (hand) return
  const busy = new Set(space.grabs().map((g) => g.id))
  const target = space.resolved.elements.find((p) => p.element.kind === 'window' && p.shown && !busy.has(p.id))
  if (!target) { last.refused = 'second hand: no window to move'; status(); return }
  const field = createPointerField({ targetAt: spaceTargetAt(space) })
  const off = connectSpaceField(space, field)
  const r = space.rectOf(target.id)
  const w = host.clientWidth
  const h = host.clientHeight
  const from = { x: w * 0.75, y: h * 0.8 }
  const grabAt = { x: r.x + Math.min(90, r.width / 3), y: r.y + 18 }
  const radius = Math.max(40, Math.min(90, w / 8))
  const MOVE_MS = 700      // the cursor goes to the bar
  const PRESS_MS = 780     // it presses there, then drags
  const DRAG_MS = 4500
  const t0 = performance.now()
  hand = { field, off }
  handButton.disabled = true
  ghost.setAttribute('data-on', '')
  const frame = (now) => {
    const t = now - t0
    let x
    let y
    let down = false
    if (t < MOVE_MS) {
      const k = reduced ? 1 : t / MOVE_MS
      x = from.x + (grabAt.x - from.x) * k
      y = from.y + (grabAt.y - from.y) * k
    } else if (t < PRESS_MS) {
      x = grabAt.x
      y = grabAt.y
      down = t >= MOVE_MS + 40
    } else if (t < PRESS_MS + DRAG_MS) {
      const a = ((t - PRESS_MS) / DRAG_MS) * Math.PI * 2
      x = grabAt.x + Math.sin(a) * radius
      y = grabAt.y + (1 - Math.cos(a)) * radius * 0.6
      down = true
    } else {
      field.sync([{ actor: 'hand', x: grabAt.x, y: grabAt.y, down: false }])
      field.destroy?.()
      off()
      hand = null
      handButton.disabled = false
      ghost.removeAttribute('data-on')
      return
    }
    field.sync([{ actor: 'hand', x, y, down }])
    ghost.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
    requestAnimationFrame(frame)
  }
  ghost.style.transform = `translate(${Math.round(from.x)}px, ${Math.round(from.y)}px)`
  requestAnimationFrame(frame)
}

// ---- go
space.on('page', () => { drawList() })
space.on('layout', centerPages)
centerPages()
status()
drawList()
// For tests and for poking at it from the console.
window.gosSpaceDemo = { space, apps, stage, SPACE_PROFILES, setProfile }
