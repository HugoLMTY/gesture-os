import { createCommands } from '../../dist/commands.js'
import { createHandoff, broadcastTransport } from '../../dist/handoff/index.js'

const $ = (id) => document.getElementById(id)
const view = $('view')

// The content (what the app owns): a few shapes and where they are. Reading it back from the DOM would also do.
let shapes = [{ x: 30, y: 40, color: '#e5484d' }, { x: 120, y: 90, color: '#30a46c' }, { x: 220, y: 40, color: '#3e63dd' }]
function draw() {
  view.replaceChildren(...shapes.map((s, i) => {
    const el = document.createElement('div')
    el.className = 'shape'
    el.style.cssText = `left:${s.x}px;top:${s.y}px;background:${s.color}`
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId)
      el.onpointermove = (m) => { s.x = m.clientX - view.getBoundingClientRect().left - 24; s.y = m.clientY - view.getBoundingClientRect().top - 24; el.style.left = `${s.x}px`; el.style.top = `${s.y}px` }
      el.onpointerup = () => { el.onpointermove = null }
    }
    return el
  }))
}

// The settings: one value, owned by `os`. The slider only drives it; the shapes read it back.
const os = createCommands()
let zoom = 1
os.value('zoom', { range: [0.5, 2], get: () => zoom, set: (v) => { zoom = v; view.style.setProperty('--zoom', v); $('zoom').value = v }, label: 'Zoom' })
$('zoom').oninput = (e) => { const g = os.grab('zoom', 'app'); g?.to(Number(e.target.value)); g?.end() }

const transport = broadcastTransport({ name: `Tab ${Math.random().toString(36).slice(2, 5)}` })
$('me').textContent = transport.self.name
const handoff = createHandoff({ transport, os })

let visible = true
handoff.register(view, {
  kind: 'shapes',
  serialize: () => shapes,
  hydrate: (content) => { shapes = content; visible = true; view.hidden = false; draw() },
  close: () => { view.hidden = true; visible = false },     // moved: it left this screen
})

const log = (text) => { $('log').textContent = `${text}\n${$('log').textContent}`.split('\n').slice(0, 6).join('\n') }
const show = (r) => log(r.ok ? `${r.mode === 'move' ? 'moved' : 'copied'} (${r.id})` : `not sent: ${r.reason}`)

// The chips: who can receive this view now.
function chips(targets) {
  const box = $('chips')
  box.replaceChildren(...targets.map((t) => {
    const chip = document.createElement('span')
    chip.className = 'chip'
    chip.append(t.name)
    for (const mode of ['move', 'copy']) {
      const b = document.createElement('button')
      b.textContent = mode === 'move' ? 'Move' : 'Copy'
      b.disabled = !visible
      b.onclick = () => handoff.send(t.id, { mode }).then(show)
      chip.append(b)
    }
    return chip
  }))
  if (targets.length === 0) box.textContent = 'no other screen: open this page in a second tab'
}
handoff.on('targets', chips)
handoff.on('transfer', (e) => { log(`${e.role} ${e.phase} ${e.peer.name}`); chips(handoff.targets()) })
handoff.on('received', () => log('received'))
draw()
chips(handoff.targets())
