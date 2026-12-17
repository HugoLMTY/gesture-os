import { createPages, attachPager, pageCommands } from '../../dist/pages/index.js'
import { createCommands } from '../../dist/index.js'

const $ = (id) => document.getElementById(id)
const viewport = $('viewport')
const track = $('track')
const nav = $('nav')
const status = $('status')
const logEl = $('log')

const TINTS = ['#2d4f9e', '#7a3f9e', '#1e7a5e', '#9e5a2d', '#9e2d56', '#2d7a9e', '#6a7a1e']
let all = [
  { id: 'home', name: 'Home' },
  { id: 'media', name: 'Media' },
  { id: 'ambient', name: 'Ambient' },
  { id: 'play', name: 'Play' },
]
let counter = 0

// The config is read when a controller is created, so a switch builds a new one on the same list and page.
let pages
let detachPager = () => undefined
let detachCommands = () => undefined
const settings = { loop: true, idle: false }

const log = (line) => {
  logEl.insertAdjacentHTML('afterbegin', `<div>${line}</div>`)
  while (logEl.children.length > 8) logEl.lastChild.remove()
}

// The pages: a real slider and a button on one page prove that controls keep their gestures.
function render() {
  track.textContent = ''
  pages.list.forEach((p, i) => {
    const el = document.createElement('section')
    el.className = 'page'
    el.dataset.page = p.id
    el.style.background = TINTS[(pages.all.findIndex((x) => x.id === p.id)) % TINTS.length]
    el.innerHTML = `<h1>${p.name ?? p.id}</h1><p>Page ${i + 1} of ${pages.list.length}. Drag the pages sideways, flick, or use the dots. Past the ends the track resists and never loops.</p>`
    if (p.id === 'media') {
      el.insertAdjacentHTML('beforeend', '<div class="row"><span>A slider keeps its drag:</span><input type="range" min="0" max="100" value="30"></div><div class="row"><button class="hit">A button (click me)</button></div>')
      el.querySelector('.hit').addEventListener('click', () => log('button clicked'))
    }
    track.append(el)
  })
  nav.textContent = ''
  const prev = Object.assign(document.createElement('button'), { textContent: '‹ Prev' })
  const next = Object.assign(document.createElement('button'), { textContent: 'Next ›' })
  prev.onclick = () => pages.prev()
  next.onclick = () => pages.next()
  nav.append(prev)
  for (const p of pages.list) {
    const b = Object.assign(document.createElement('button'), { textContent: p.name ?? p.id, className: 'dot' })
    b.onclick = () => pages.go(p.id)
    b.dataset.id = p.id
    nav.append(b)
  }
  nav.append(next)
  draw()
}

function draw() {
  const at = Math.max(pages.index, 0) + pages.drag.offset
  track.style.transition = pages.drag.active ? 'none' : 'transform .35s cubic-bezier(.2,.8,.2,1)'
  track.style.transform = `translateX(${-at * 100}%)`
  for (const b of nav.querySelectorAll('.dot')) {
    if (b.dataset.id === pages.current) b.setAttribute('aria-current', 'page')
    else b.removeAttribute('aria-current')
  }
  status.textContent = `${pages.current ?? '-'} · ${pages.index + 1}/${pages.list.length}${pages.drag.active ? ` · drag ${pages.drag.offset.toFixed(2)}` : ''}`
}

function build() {
  const previous = pages
  const current = previous?.current ?? undefined
  detachPager(); detachCommands(); previous?.destroy()
  pages = createPages({ pages: all, current, config: { loop: settings.loop, idleMs: settings.idle ? 6000 : null, idlePage: 'home' } })
  pages.on('change', (e) => { log(`change ${e.previous} → ${e.current} (${e.why})`); draw() })
  pages.on('drag', draw)
  pages.on('list', () => { log('list changed'); render() })
  pages.on('idle', (e) => log(`idle → ${e.page}`))
  detachPager = attachPager(viewport, pages)   // a press already calls pages.touch()
  const os = createCommands({})
  detachCommands = pageCommands(pages, os, { choice: true })
  window.__pages = pages
  render()
}

const toggle = (id, key, say) => {
  $(id).onclick = (ev) => {
    settings[key] = !settings[key]
    ev.currentTarget.setAttribute('aria-pressed', String(settings[key]))
    log(say(settings[key]))
    build()
  }
}
toggle('loop', 'loop', (on) => `loop ${on ? 'on' : 'off'}`)
toggle('idle', 'idle', (on) => (on ? 'idle return: back to Home after 6 s' : 'idle return off'))
$('hide').onclick = () => {
  all = all.map((p) => (p.id === 'media' ? { ...p, on: p.on === false } : p))
  pages.setPages(all)
}
$('add').onclick = () => { counter++; all = [...all, { id: `extra-${counter}`, name: `Extra ${counter}` }]; pages.setPages(all) }
$('remove').onclick = () => { all = all.slice(0, -1); pages.setPages(all) }

build()
