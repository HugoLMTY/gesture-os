// Three pages: createPlaces({ presence, pages }) gives each page a canvas (space `page:<id>`); following brings the page by itself.
import { attachCanvas, broadcastTransport, createPresence, createPlaces } from '../../dist/presence/index.js'
import { createPages } from '../../dist/pages/index.js'

const $ = (id) => document.getElementById(id)
const log = (text) => { $('log').textContent = `${text}\n${$('log').textContent}`.split('\n').slice(0, 4).join('\n') }
const TINTS = { one: '#2d4f9e', two: '#7a3f9e', three: '#1e7a5e' }
const IDS = Object.keys(TINTS)

const transport = broadcastTransport({ name: `Tab ${Math.random().toString(36).slice(2, 5)}` })
// Tabs of one browser: the presence starts once the transports have met. A tab that opens while another one is there can lose
// that tab's first presence message (it travels before the transport's own hello), so it would never list it.
await new Promise((resolve) => setTimeout(resolve, 300))
const presence = createPresence({ transport, session: 'places-demo-pages' })
$('me').textContent = transport.self.name
const pages = createPages({ pages: IDS.map((id) => ({ id })), current: 'one' })
const places = createPlaces({ presence, pages })

for (const id of IDS) {
  const tab = document.createElement('button')
  tab.id = `tab-${id}`; tab.textContent = `Page ${id}`
  tab.onclick = () => pages.go(id)                         // my own change: it stops a follow
  $('tabs').append(tab)
  const view = document.createElement('section')
  view.className = 'view'; view.id = id; view.style.background = TINTS[id]
  view.innerHTML = `<h2>Page ${id}</h2>`
  $('views').append(view)
  attachCanvas(view, places.page(id))                      // a page canvas is shown by `pages`; this only publishes the cursor
}
const sync = () => {
  for (const id of IDS) { $(id).hidden = pages.current !== id; $(`tab-${id}`).setAttribute('aria-pressed', String(pages.current === id)) }
  drawCursors()
}
function drawCursors() {
  for (const id of IDS) {
    for (const el of [...$(id).querySelectorAll('.cursor')]) el.remove()
    for (const p of presence.participants()) {
      if (p.self || !p.cursor || p.cursor.space !== places.page(id).space) continue
      const el = document.createElement('div')
      el.className = 'cursor'; el.dataset.id = p.id
      el.style.cssText = `left:${p.cursor.x * 100}%;top:${p.cursor.y * 100}%;background:${p.color}`
      el.innerHTML = `<span>${p.name}</span>`
      $(id).append(el)
    }
  }
}
function drawChips() {
  const others = presence.participants().filter((p) => !p.self)
  $('chips').replaceChildren(...(others.length ? others : [document.createTextNode('no other screen')]).map((p) => {
    if (!p.id) return p
    const chip = document.createElement('span')
    chip.className = 'chip'
    chip.innerHTML = `<i style="background:${p.color}"></i>${p.name} <span class="where">${places.placeOf(p.id)?.page ?? '?'}</span>`
    const b = document.createElement('button')
    b.textContent = presence.self.following === p.id ? 'Following' : 'Follow'
    b.onclick = () => presence.follow(p.id)
    chip.append(b)
    return chip
  }))
  $('stop').hidden = presence.self.following === null
}
pages.on('change', sync)
presence.on('cursor', drawCursors)
presence.on('participants', drawChips)
presence.on('follow', ({ id }) => { log(id ? `following ${presence.get(id)?.name}` : 'not following'); drawChips() })
places.on('place', drawChips)
for (const id of IDS) places.page(id).on('here', (l) => log(`page ${id}: ${l.map((p) => p.name).join(', ')}`))
$('stop').onclick = () => presence.follow(null)
sync(); drawChips()
