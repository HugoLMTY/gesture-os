import { createPanels, localStorageStore, markObstacle } from '../../dist/panels/index.js'

const stage = document.getElementById('stage')
const $ = (id) => document.getElementById(id)

// autosave: false -> the draft is saved by the Save button; Revert goes back to the saved layout.
const panels = createPanels({ store: localStorageStore('gesture-os.panels.demo'), autosave: false })
panels.setHost(stage)

// Obstacles: the bottom bar for every controller, the strip for this one (it slides in and out: followed while it moves).
markObstacle($('bottom-bar'))
panels.trackObstacle('strip', $('strip'), { gap: 12 })
$('toggle-strip').addEventListener('click', () => { $('strip').hidden = !$('strip').hidden })

// Icons: Lucide only (lucide.dev, ISC licence), inlined so the demo needs no package.
const svg = (cls, body) => `<svg class="icon ${cls}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"
  stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`
const ICONS = {
  lock: svg('icon-lock', '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'),
  lockOpen: svg('icon-lock-open', '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>'),
  x: svg('icon-x', '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
}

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
      <button data-act="pin" title="Lock" aria-label="Lock">${ICONS.lockOpen}${ICONS.lock}</button>
      <button data-act="hide" title="Close" aria-label="Close">${ICONS.x}</button></div>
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

// Palette: the shadcn variables that anubis-ui's `shadcn` preset generates (here Teardown's light and dark values,
// only the ones this page reads). "Default" sets none, so the CSS fallbacks apply.
const PALETTES = {
  'Teardown light': { scheme: 'light', vars: {
    'background': '#ffffff', 'foreground': '#080a0b', 'card': '#ffffff', 'card-foreground': '#080a0b',
    'border': '#e4e6e8', 'muted': '#f4f5f5', 'muted-foreground': '#6f777d', 'accent': '#fafafa',
    'accent-foreground': '#15181a', 'ring': '#9fa7ad', 'sidebar': '#fafafa', 'sidebar-foreground': '#080a0b',
  } },
  'Teardown dark': { scheme: 'dark', vars: {
    'background': '#090b0c', 'foreground': '#eceef0', 'card': '#15181a', 'card-foreground': '#eceef0',
    'border': '#333b3f', 'muted': '#1e2325', 'muted-foreground': '#abb5bb', 'accent': '#242a2d',
    'accent-foreground': '#eceef0', 'ring': '#55636a', 'sidebar': '#15181a', 'sidebar-foreground': '#eceef0',
  } },
}
const setPalette = (name) => {
  const root = document.documentElement
  for (const { vars } of Object.values(PALETTES)) for (const k of Object.keys(vars)) root.style.removeProperty('--' + k)
  const palette = PALETTES[name]
  for (const [k, v] of Object.entries(palette?.vars ?? {})) root.style.setProperty('--' + k, v)
  root.style.colorScheme = palette?.scheme ?? ''   // native buttons and select follow the palette
  $('palette').value = palette ? name : 'Default'
  localStorage.setItem('gesture-os.demo.palette', $('palette').value)
}
$('palette').addEventListener('change', (e) => setPalette(e.target.value))
setPalette(localStorage.getItem('gesture-os.demo.palette') ?? 'Default')
