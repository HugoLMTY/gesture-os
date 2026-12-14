import { createPanels, localStorageStore } from '../../dist/panels/index.js'

const stage = document.getElementById('stage')
const $ = (id) => document.getElementById(id)

// autosave: false -> the draft is saved by the Save button; Revert goes back to the saved layout.
const panels = createPanels({ store: localStorageStore('gesture-os.panels.demo'), autosave: false })
panels.setHost(stage)

const DEFS = [
  { id: 'notes', title: 'Notes', text: 'Drag the bar. Double tap it to collapse. Arrow keys move the focused bar (Shift = faster).', def: { width: 260, resize: 'x', arrangeOrder: 0 } },
  { id: 'log', title: 'Log', text: 'This one is resizable in both directions (the grip, bottom right).', def: { width: 300, resize: 'xy', defaultPosition: { anchor: 'top-right', x: 8, y: 8 }, arrangeOrder: 1 } },
  { id: 'tools', title: 'Tools', text: 'Anchored bottom left. Lock it with the padlock: no more moving or resizing.', def: { width: 220, resize: 'x', defaultPosition: { anchor: 'bottom-left', x: 8, y: 8 }, arrangeOrder: 2 } },
]

for (const { id, title, text, def } of DEFS) {
  const el = document.createElement('section')
  el.className = 'panel'
  el.innerHTML = `
    <div class="bar"><span class="title"></span>
      <button data-act="pin" title="Lock">&#128274;</button><button data-act="hide" title="Close">&times;</button></div>
    <div class="body"><p></p></div>
    <button class="grip" aria-label="Resize"></button>`
  el.querySelector('.title').textContent = title
  el.querySelector('p').textContent = text
  stage.append(el)
  const panel = panels.define({ id, ...def })
  panel.mount({ root: el, bar: el.querySelector('.bar'), resize: el.querySelector('.grip'), content: el.querySelector('.body') })
  el.querySelector('[data-act=pin]').addEventListener('click', () => panel.pin())
  el.querySelector('[data-act=hide]').addEventListener('click', () => panel.hide())

  const toggle = document.createElement('button')
  toggle.textContent = title
  toggle.addEventListener('click', () => panel.toggle())
  $('toggles').append(toggle)
}

const status = () => {
  $('status').textContent = panels.dirty ? 'unsaved changes' : 'saved'
  $('save').disabled = !panels.dirty
  $('revert').disabled = !panels.dirty
  $('rearrange').disabled = !panels.canRearrange
}
panels.on('dirty', status)
panels.on('change', status)
panels.on('saved', status)
$('save').addEventListener('click', () => panels.save())
$('revert').addEventListener('click', () => panels.revert())
$('rearrange').addEventListener('click', () => panels.rearrange())
panels.ready.then(status)
