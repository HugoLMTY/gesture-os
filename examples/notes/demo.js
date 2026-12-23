import { broadcastTransport, createHandoff, createNotes } from '../../dist/handoff/index.js'

const $ = (id) => document.getElementById(id)
const board = $('board')
const SVG = 'http://www.w3.org/2000/svg'

// One store per tab: two tabs of one browser stand for two screens. The name stays with the tab across reloads.
const name = (sessionStorage.gosNotesName ??= `Tab ${Math.random().toString(36).slice(2, 5)}`)
const KEY = `gos-notes:${name}`
const transport = broadcastTransport({ name })
const handoff = createHandoff({ transport })
const notes = createNotes({
  handoff,
  name,
  store: { load: () => JSON.parse(localStorage.getItem(KEY) ?? 'null'), save: (data) => localStorage.setItem(KEY, JSON.stringify(data)) },
})
$('me').textContent = name
const say = (text) => { $('status').textContent = text }
const drawing = new Set()

const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e }
const line = (points) => {
  const p = document.createElementNS(SVG, 'polyline')
  p.setAttribute('points', points.join(' '))
  return p
}

function card(note) {
  const root = el('div', { className: 'note' })
  root.dataset.id = note.id
  root.classList.toggle('drawing', drawing.has(note.id))
  root.style.left = `${note.at.x * (board.clientWidth - 252)}px`
  root.style.top = `${note.at.y * (board.clientHeight - 230)}px`

  const head = el('div', { className: 'head' },
    el('span', { textContent: `${note.pinned ? '📌 ' : ''}${note.from ? `from ${note.from.name}` : 'mine'}` }),
    el('button', { textContent: '✕', onclick: () => notes.close(note.id) }))
  head.onpointerdown = (down) => {
    if (note.pinned || down.target.tagName === 'BUTTON') return
    head.setPointerCapture(down.pointerId)
    const from = { x: down.clientX - root.offsetLeft, y: down.clientY - root.offsetTop }
    let at = note.at
    head.onpointermove = (m) => {
      root.style.left = `${m.clientX - from.x}px`
      root.style.top = `${m.clientY - from.y}px`
      at = { x: (m.clientX - from.x) / (board.clientWidth - 252), y: (m.clientY - from.y) / (board.clientHeight - 230) }
    }
    head.onpointerup = head.onpointercancel = () => { head.onpointermove = null; notes.move(note.id, at); draw() }
  }

  // The text, as a value: a note is never HTML. The strokes over it, in a 0..1 box.
  const text = el('textarea', { value: note.text, maxLength: 1000, oninput: () => notes.edit(note.id, { text: text.value }) })
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', '0 0 1 1')
  svg.setAttribute('preserveAspectRatio', 'none')
  svg.append(...note.strokes.map(line))
  svg.onpointerdown = (down) => {
    svg.setPointerCapture(down.pointerId)
    const r = svg.getBoundingClientRect()
    const point = (e) => [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]
    const points = point(down)
    const live = line(points)
    svg.append(live)
    svg.onpointermove = (m) => { points.push(...point(m)); live.setAttribute('points', points.join(' ')) }
    svg.onpointerup = svg.onpointercancel = () => {
      svg.onpointermove = null
      if (points.length < 4) points.push(...points)
      if (!notes.stroke(note.id, points)) draw()
    }
  }

  const button = (label, run) => el('button', { textContent: label, onclick: run })
  const report = (results) => say(results.map((r) => (r.ok ? `${r.mode === 'move' ? 'moved' : 'copied'}` : `not sent: ${r.message ?? r.reason}`)).join(', '))
  const actions = el('div', { className: 'actions' },
    button(drawing.has(note.id) ? 'Write' : 'Draw', () => { if (!drawing.delete(note.id)) drawing.add(note.id); draw() }),
    button('Undo stroke', () => notes.undoStroke(note.id)),
    button(note.pinned ? 'Unpin' : 'Pin', () => (note.pinned ? notes.unpin(note.id) : notes.pin(note.id))),
    ...notes.targets().map((t) => button(`Send to ${t.name}`, () => notes.send(note.id, t.id).then(report))))
  if (note.from) actions.append(button('Reply', () => notes.reply(note.id).then((r) => report([r]))))

  root.append(head, el('div', { className: 'box' }, text, svg), actions)
  return root
}

function draw() {
  // Typing changes the note: keep the field being typed in, and its caret.
  const typing = document.activeElement?.tagName === 'TEXTAREA' ? document.activeElement : null
  const id = typing?.closest('.note').dataset.id
  const caret = typing?.selectionStart
  board.replaceChildren(...notes.list().map(card))
  if (id === undefined) return
  const again = board.querySelector(`[data-id="${CSS.escape(id)}"] textarea`)
  again?.focus()
  again?.setSelectionRange(caret, caret)
}

$('add').onclick = () => { if (!notes.create()) say('too many notes') }
notes.on('change', draw)
notes.on('received', (e) => say(`${e.updated ? 'updated' : 'received'} from ${e.from.name}`))
notes.on('refused', (e) => say(`refused from ${e.from.name}: ${e.reason}`))
handoff.on('targets', draw)
addEventListener('resize', draw)
draw()
