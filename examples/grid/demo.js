import { createGrid, firstFreeSpot, removeTile, sanitizeGrid, sizeLabel, transposed, transposedRange } from '../../dist/grid/index.js'

const $ = (id) => document.getElementById(id)
const host = $('host')
const cellsEl = $('cells')
const slot = $('slot')

// Icons: Lucide only (lucide.dev, ISC licence), inlined so the demo needs no package.
const svg = (body) => `<svg class="icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`
const ICONS = {
  lightbulb: svg('<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>'),
  clock: svg('<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>'),
  music: svg('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'),
  tv: svg('<rect width="20" height="15" x="2" y="7" rx="2" ry="2"/><polyline points="17 2 12 7 7 2"/>'),
  calendar: svg('<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>'),
  grip: svg('<circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>'),
  x: svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
  rotate: svg('<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>'),
  reset: svg('<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>'),
}

const time = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
// Size ranges are written for the portrait grid (6 columns, 8 rows); landscape uses them sideways (transposedRange).
const WIDGETS = {
  lights: { name: 'Lights', icon: 'lightbulb', tint: 'linear-gradient(135deg, #f0965e, #b45309)', range: { min: { w: 2, h: 2 }, max: { w: 6, h: 4 } }, size: [4, 3], body: () => '<div class="big">4 on</div>Living room, kitchen' },
  clock: { name: 'Clock', icon: 'clock', tint: 'linear-gradient(135deg, #4a5472, #262c3b)', range: { min: { w: 1, h: 1 }, max: { w: 3, h: 2 } }, size: [2, 2], body: () => `<div class="big" data-clock>${time()}</div>` },
  weather: { name: 'Weather', icon: 'sun', tint: 'linear-gradient(160deg, #57c0f3, #2a7ab8)', range: { min: { w: 2, h: 2 }, max: { w: 6, h: 3 }, tall: { maxW: 3, maxH: 6 } }, size: [2, 3], body: () => '<div class="big">18°</div>Partly cloudy' },
  music: { name: 'Music', icon: 'music', tint: 'linear-gradient(135deg, #8b5cf6, #4c1d95)', range: { min: { w: 2, h: 2 }, max: { w: 6, h: 4 } }, size: [4, 2], body: () => 'Now playing<div class="big">Bass Trap</div>' },
  tv: { name: 'TV', icon: 'tv', tint: 'linear-gradient(135deg, #0c7f78, #134e4a)', range: { min: { w: 2, h: 2 }, max: { w: 4, h: 3 } }, size: [3, 2], body: () => 'Living room<div class="big">Off</div>' },
  calendar: { name: 'Calendar', icon: 'calendar', tint: 'linear-gradient(135deg, #f07167, #9f1239)', range: { min: { w: 2, h: 2 }, max: { w: 4, h: 4 } }, size: [2, 2], body: () => `<div class="big">${new Date().getDate()}</div>${new Date().toLocaleDateString([], { weekday: 'long' })}` },
}
const DEFAULT = [
  { id: 'lights', col: 0, row: 0, width: 4, height: 3 },
  { id: 'clock', col: 4, row: 0, width: 2, height: 2 },
  { id: 'weather', col: 4, row: 2, width: 2, height: 3 },
  { id: 'music', col: 0, row: 3, width: 4, height: 2 },
  { id: 'tv', col: 0, row: 5, width: 3, height: 2 },
]

const PORTRAIT = { columns: 6, rows: 8, sizeOf: (id) => WIDGETS[id]?.range }
const LANDSCAPE = { columns: 8, rows: 6, sizeOf: (id) => transposedRange(WIDGETS[id]?.range) }
const KEY = 'gesture-os.grid.demo'

// The layout is kept in portrait cells; landscape shows it sideways, like a wall that can be turned.
let landscape = false
const limits = () => (landscape ? LANDSCAPE : PORTRAIT)
const load = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    // The same lenient check a server runs on what a client sends.
    if (saved) return sanitizeGrid(saved, PORTRAIT, { accept: (id) => id in WIDGETS })
  } catch { /* unreadable: the default */ }
  return DEFAULT
}
let layout = load()
const shown = () => (landscape ? layout.map(transposed) : layout)

const grid = createGrid({ limits: limits(), tiles: shown(), cells: 'fill' })
grid.setHost(host)

const nodes = new Map()
const status = (text) => { $('status').textContent = text }

function place(el, box) {
  if (!box) return
  el.style.transform = `translate(${box.x}px, ${box.y}px)`
  el.style.width = `${box.width}px`
  el.style.height = `${box.height}px`
}

function tileNode(id) {
  const w = WIDGETS[id]
  const el = document.createElement('section')
  el.className = 'tile'
  el.style.setProperty('--tint', w.tint)
  el.innerHTML = `
    <div class="head">${ICONS[w.icon]}<span class="name"></span><span class="size"></span></div>
    <div class="body">${w.body()}</div>
    <div class="tools"><div class="grip" title="Move" aria-label="Move">${ICONS.grip}</div>
      <button class="remove" title="Remove" aria-label="Remove">${ICONS.x}</button></div>
    <div class="corner" title="Resize" aria-label="Resize"></div>`
  el.querySelector('.name').textContent = w.name
  el.querySelector('.remove').addEventListener('click', () => commit(removeTile(shown(), id), `${w.name} back in the tray`))
  host.append(el)
  const unmount = grid.mount({ id, root: el, grip: el.querySelector('.grip'), resize: el.querySelector('.corner') })
  return { el, unmount }
}

let ghost = null
function render() {
  const plan = grid.preview ?? grid.tiles
  const track = grid.track
  const ids = new Set(plan.map((t) => t.id))
  for (const t of plan) {
    if (!nodes.has(t.id) && WIDGETS[t.id] && !(track?.kind === 'place' && track.id === t.id)) nodes.set(t.id, tileNode(t.id))
  }
  for (const [id, node] of nodes) {
    if (!ids.has(id)) { node.unmount(); node.el.remove(); nodes.delete(id) }
  }
  for (const t of plan) {
    const node = nodes.get(t.id)
    if (!node) continue
    const following = track && track.id === t.id && track.kind !== 'place'
    place(node.el, following ? track.box : grid.box(t))
    node.el.querySelector('.size').textContent = following ? sizeLabel(track.width, track.height) : sizeLabel(t.width, t.height)
  }
  // The dashed slot: where the dragged tile would land.
  const showSlot = !!track && track.inside
  slot.classList.toggle('on', showSlot)
  slot.classList.toggle('bad', !!track && !track.valid)
  if (showSlot) place(slot, grid.box(track))
  // A widget dragged from the tray.
  if (track?.kind === 'place') {
    if (!ghost) {
      ghost = document.createElement('div')
      ghost.className = 'ghost'
      ghost.style.setProperty('--tint', WIDGETS[track.id].tint)
      ghost.innerHTML = ICONS[WIDGETS[track.id].icon]
      host.append(ghost)
    }
    ghost.classList.toggle('out', !track.inside)
    place(ghost, track.box)
  } else if (ghost) { ghost.remove(); ghost = null }
}

function drawCells() {
  cellsEl.textContent = ''
  const { columns, rows } = limits()
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const c = document.createElement('div')
      c.className = 'cell'
      place(c, grid.box({ col, row, width: 1, height: 1 }))
      cellsEl.append(c)
    }
  }
}

function renderTray() {
  const items = $('tray-items')
  items.textContent = ''
  const free = Object.keys(WIDGETS).filter((id) => !layout.some((t) => t.id === id))
  $('tray-empty').hidden = free.length > 0
  for (const id of free) {
    const w = WIDGETS[id]
    const size = landscape ? [w.size[1], w.size[0]] : w.size
    const el = document.createElement('div')
    el.className = 'tray-item'
    el.innerHTML = `<span class="swatch" style="background:${w.tint}">${ICONS[w.icon]}</span><span></span><small>${sizeLabel(size[0], size[1])}</small>`
    el.children[1].textContent = w.name
    // Drag it onto the grid, or tap it: it goes to the first free spot.
    el.addEventListener('pointerdown', (e) => grid.beginPlace(id, { width: size[0], height: size[1] }, e))
    el.addEventListener('click', () => {
      if (grid.recentlyDragged() || layout.some((t) => t.id === id)) return
      const spot = firstFreeSpot(grid.tiles, { width: size[0], height: size[1] }, limits())
      if (spot) grid.placeAt({ id, ...spot, width: size[0], height: size[1] })
      else status(`No room left for ${w.name}`)
    })
    items.append(el)
  }
}

// The app owns the layout: the grid proposes, the app applies.
function commit(tiles, text) {
  layout = landscape ? tiles.map(transposed) : tiles
  localStorage.setItem(KEY, JSON.stringify(layout))
  grid.setTiles(shown())
  render()
  renderTray()
  if (text) status(text)
}

const NUDGE = { top: [0, -6], bottom: [0, 6], left: [-6, 0], right: [6, 0] }
grid.on('preview', render)
grid.on('track', render)
grid.on('metrics', () => { drawCells(); render() })
grid.on('cancel', render)
grid.on('commit', ({ kind, id, tile, tiles }) => {
  const name = WIDGETS[id].name
  const what = kind === 'resize' ? `${name} is now ${sizeLabel(tile.width, tile.height)}` : `${name} at column ${tile.col + 1}, row ${tile.row + 1}`
  commit(tiles, kind === 'place' ? `${name} added` : what)
})
grid.on('refused', ({ id, reason, edge, fresh }) => {
  if (!fresh) return
  status({ edge: 'The edge of the grid', min: 'Smallest size', max: 'Largest size', push: 'No room to push the others' }[reason] + ` (${WIDGETS[id]?.name})`)
  const el = nodes.get(id)?.el
  if (!el) return
  const [nx, ny] = NUDGE[edge] ?? [0, 0]
  el.style.setProperty('--nx', `${nx}px`)
  el.style.setProperty('--ny', `${ny}px`)
  el.classList.remove('refused')
  void el.offsetWidth
  el.classList.add('refused')
})
grid.on('select', ({ id }) => {
  for (const [other, node] of nodes) node.el.classList.toggle('selected', other === id && !node.el.classList.contains('selected'))
})
grid.on('cell', () => { for (const node of nodes.values()) node.el.classList.remove('selected') })

function setOrientation(next) {
  grid.cancel()
  landscape = next
  host.style.setProperty('--ratio', landscape ? '4 / 3' : '3 / 4')
  grid.setLimits(limits())
  grid.setTiles(shown())
  $('orient').setAttribute('aria-pressed', String(landscape))
  drawCells()
  render()
  renderTray()
}

$('orient').innerHTML = `${ICONS.rotate}<span>Landscape</span>`
$('reset').innerHTML = `${ICONS.reset}<span>Reset</span>`
$('orient').addEventListener('click', () => setOrientation(!landscape))
$('reset').addEventListener('click', () => commit(landscape ? DEFAULT.map(transposed) : DEFAULT, 'Back to the default layout'))
setInterval(() => document.querySelectorAll('[data-clock]').forEach((el) => { el.textContent = time() }), 10_000)

setOrientation(false)
