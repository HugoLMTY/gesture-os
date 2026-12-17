import { createApps, createAppStage } from '../../dist/apps/index.js'
import { attachPager } from '../../dist/pages/index.js'
import { createCommands } from '../../dist/index.js'
import { createHome, homeCommands, movedTile, withAutoLandscape, withOwnLandscape, tilesInView } from '../../dist/home/index.js'

const $ = (id) => document.getElementById(id)
const screen = $('screen')
const track = $('track')
const dots = $('dots')
const status = $('status')
const logEl = $('log')
const log = (line) => { logEl.textContent = line }

// ---- the applications: the home only gives them an element and says when they are active
const apps = createApps()
apps.register({
  id: 'counter',
  name: 'Counter',
  keepAlive: false,
  mount(el, ctx) {
    let n = ctx.state?.n ?? 0
    el.innerHTML = '<div class="count"></div><button type="button">+1</button><button type="button" data-home>Home</button>'
    const out = el.querySelector('.count')
    const draw = () => { out.textContent = String(n) }
    el.querySelector('button').addEventListener('click', () => { n++; draw() })
    el.querySelector('[data-home]').addEventListener('click', () => ctx.home())
    draw()
    return { snapshot: () => ({ n }), unmount: () => { el.textContent = '' } }
  },
})
apps.register({
  id: 'clock',
  name: 'Clock',
  mount(el) {
    const view = document.createElement('div')
    view.className = 'clock'
    el.append(view)
    let timer = 0
    const tick = () => { view.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) }
    const start = () => { clearInterval(timer); tick(); timer = setInterval(tick, 500) }
    start()
    return { pause: () => clearInterval(timer), resume: start, unmount: () => { clearInterval(timer); view.remove() } }
  },
})
apps.register({
  id: 'sky',
  name: 'Sky',
  mount(el) {
    const view = document.createElement('div')
    view.className = 'sky'
    el.append(view)
    return { pause: () => { view.dataset.state = 'paused' }, resume: () => { delete view.dataset.state }, unmount: () => view.remove() }
  },
})
createAppStage($('front'), apps)   // an application opened from a tile fills the screen

// ---- one document, portrait and landscape
const t = (id, col, row, width, height, extra = {}) => ({ id, col, row, width, height, ...extra })
const limits = {
  columns: 4,
  rows: 6,
  sizeOf: (id) => (id.startsWith('banner') ? { min: { w: 2, h: 1 }, max: { w: 4, h: 2 } } : { min: { w: 1, h: 1 }, max: { w: 2, h: 3 } }),
}
const rules = { limits, uniqueRef: true, knows: (tile) => tile.type !== 'app' || apps.get(tile.ref) !== null }
const initial = {
  v: 1,
  pages: [
    {
      id: 'main', name: 'Main', backdrop: 'sky',
      tiles: [
        t('banner-hello', 0, 0, 4, 1, { ref: 'hello' }),
        t('counter', 0, 1, 1, 1, { type: 'app', ref: 'counter' }),
        t('clock', 1, 1, 1, 1, { type: 'app', ref: 'clock' }),
        t('weather', 0, 2, 2, 2, { ref: 'weather' }),
      ],
    },
    {
      id: 'more', name: 'More',
      tiles: [t('notes', 0, 0, 2, 2, { ref: 'notes' }), t('lights', 2, 0, 2, 1, { ref: 'lights' }), t('counter2', 2, 1, 1, 1, { type: 'app', ref: 'counter' })],
      landscape: [t('notes', 0, 0, 2, 2, { ref: 'notes' }), t('lights', 2, 0, 3, 1, { ref: 'lights' })],
    },
    { id: 'clockpage', name: 'Clock', kind: 'app', app: 'clock' },
  ],
}

const home = createHome({ doc: initial, rules, apps, pages: { config: { loop: false } } })
const os = createCommands()
homeCommands(home, os, { choice: true })
const detachPager = attachPager($('viewport'), home.pages)

// Controlled: the demo is the owner of the document. A change is proposed, then applied by this handler.
home.on('commit', (e) => { log(`commit: ${e.doc.pages.map((p) => p.id).join(', ')}`); home.setDoc(e.doc) })
home.on('tile', (e) => log(`widget tile "${e.tile.ref}" on page "${e.page}"`))

// ---- drawing
const sections = new Map()
function sectionOf(page) {
  let s = sections.get(page.id)
  if (s) return s
  const el = document.createElement('section')
  el.className = 'page'
  el.dataset.page = page.id
  el.innerHTML = '<div class="layer backdrop"></div><div class="layer app"></div><div class="layer tiles"><div class="cells"></div></div>'
  s = { el, backdrop: el.querySelector('.backdrop'), app: el.querySelector('.app'), cells: el.querySelector('.cells') }
  sections.set(page.id, s)
  return s
}

function drawTiles(page, s) {
  const landscape = home.landscape
  const { columns: cols, rows } = home.limits   // the grid of the orientation shown
  s.cells.textContent = ''
  for (const tile of tilesInView(page, landscape)) {
    const box = document.createElement('div')
    box.className = 'tile'
    box.dataset.type = tile.type
    box.dataset.tile = tile.id
    Object.assign(box.style, {
      left: `${(tile.col / cols) * 100}%`, top: `${(tile.row / rows) * 100}%`,
      width: `${(tile.width / cols) * 100}%`, height: `${(tile.height / rows) * 100}%`,
    })
    const label = apps.get(tile.ref)?.name ?? tile.ref
    box.innerHTML = `<button type="button"><span>${label}</span><small>${tile.type === 'app' ? 'application' : 'widget'} · ${tile.width}×${tile.height}</small></button>`
    box.firstChild.addEventListener('click', () => home.activate(page.id, tile.id))
    s.cells.append(box)
  }
}

function render() {
  const shown = home.doc.pages.filter((p) => home.pages.list.some((l) => l.id === p.id))
  const keep = new Set(shown.map((p) => p.id))
  for (const [id, s] of sections) if (!keep.has(id)) { s.el.remove(); sections.delete(id) }
  for (const page of shown) {
    const s = sectionOf(page)
    s.el.dataset.kind = page.kind
    track.append(s.el)   // keeps the order, never rebuilds an element
    drawTiles(page, s)
    // the host attaches the elements; the home decides when the applications run
    home.embedOf(page.id, 'page')?.attach(s.app)
    home.embedOf(page.id, 'backdrop')?.attach(s.backdrop)
  }
  dots.textContent = ''
  for (const p of home.pages.list) dots.append(Object.assign(document.createElement('i'), { title: p.name ?? p.id }))
  draw()
}

function draw() {
  const at = Math.max(home.pages.index, 0) + home.pages.drag.offset
  track.style.transition = home.pages.drag.active ? 'none' : 'transform .3s cubic-bezier(.2,.8,.2,1)'
  track.style.transform = `translateX(${-at * 100}%)`
  dots.querySelectorAll('i').forEach((d, i) => { if (i === home.pages.index) d.setAttribute('aria-current', 'page'); else d.removeAttribute('aria-current') })
  screen.dataset.orientation = home.landscape ? 'landscape' : 'portrait'
  $('orientation').setAttribute('aria-pressed', String(home.landscape))
  const page = home.doc.pages.find((p) => p.id === home.pages.current)
  $('own').setAttribute('aria-pressed', String(!!page?.landscape))
  $('own').disabled = !page || page.kind === 'app'
  status.textContent = `${home.pages.current ?? '-'} · ${home.pages.index + 1}/${home.pages.list.length} · ${home.landscape ? 'landscape' : 'portrait'} · front: ${apps.front() ?? 'none'}`
}

home.on('doc', render)
home.on('view', () => { render() })
home.on('embeds', render)   // an embed was made or stopped: attach the elements again
home.pages.on('drag', draw)
apps.on('front', draw)

$('orientation').onclick = () => home.setLandscape(!home.landscape)
$('own').onclick = () => {
  const page = home.doc.pages.find((p) => p.id === home.pages.current)
  if (!page) return
  home.propose(page.landscape ? withAutoLandscape(home.doc, page.id) : withOwnLandscape(home.doc, page.id))
}
$('move').onclick = () => {
  const from = home.pages.current
  const to = home.pages.list[home.pages.index + 1]?.id
  const tile = home.tiles(from)[0]
  if (!from || !to || !tile) return log('nothing to move there')
  const next = movedTile(home.doc, from, tile.id, to, home.landscape, rules)
  if (next === home.doc) return log('no room, or the same reference is already there')
  home.propose(next)
}
$('show').onclick = () => os.run('home.show')

window.__home = home
window.__apps = apps
render()
void detachPager
