import { createDrag } from '../../dist/drag/index.js'

// A library of nested folders and cards, as plain data. The DOM is built once; moving a node moves the element.
const tree = [
  { id: 'f-cours', name: 'Lessons', folder: true, children: [
    { id: 'f-cross', name: 'Cross stitch', folder: true, children: [
      { id: 'f-alpha', name: 'Alphabets', folder: true, children: [{ id: 'c-abc', name: 'Block ABC' }, { id: 'c-curl', name: 'Curly caps' }] },
      { id: 'c-rose', name: 'Rose' },
    ] },
    { id: 'c-zebra', name: 'Zebra' },
  ] },
  { id: 'f-misc', name: 'Misc', folder: true, children: [] },
  { id: 'f-empty', name: 'Archive', folder: true, children: [] },
  ...Array.from({ length: 14 }, (_, i) => ({ id: `c-${i}`, name: `Pattern ${String(i + 1).padStart(2, '0')}` })),
]

const lib = document.getElementById('lib')
const status = document.getElementById('status')
const say = (t) => { status.textContent = t }
const hue = (id) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7)

const swatch = (id) => { const s = document.createElement('span'); s.className = 'swatch'; s.style.background = `hsl(${hue(id)} 55% 52%)`; return s }
function build(node) {
  const li = document.createElement('li')
  li.dataset.id = node.id
  const name = document.createElement('span'); name.className = 'name'; name.textContent = node.name
  if (!node.folder) {
    li.className = 'card'
    li.setAttribute('data-gos-drag', '')
    li.append(swatch(node.id), name)
    return li
  }
  li.className = 'folder'
  li.setAttribute('data-gos-drop', '')
  const row = document.createElement('div'); row.className = 'row'; row.setAttribute('data-gos-drag', ''); row.dataset.id = node.id
  const chev = document.createElement('span'); chev.className = 'chev'; chev.textContent = '▸'
  const count = document.createElement('small')
  row.append(chev, swatch(node.id), name, count)
  const kids = document.createElement('ul'); kids.className = 'children'
  for (const c of node.children) kids.append(build(c))
  const empty = document.createElement('div'); empty.className = 'empty'; empty.textContent = 'Empty'
  li.append(row, kids, empty)
  row.addEventListener('click', () => { li.toggleAttribute('data-open'); count.textContent = '' })
  return li
}
for (const n of tree) lib.append(build(n))

const countOf = (li) => li.querySelectorAll(':scope > ul.children > li').length
const refreshCounts = () => { for (const li of lib.querySelectorAll('li.folder')) li.querySelector(':scope > .row small').textContent = String(countOf(li)) }
refreshCounts()

// The item a source stands for: the folder <li> for a folder's header row, the card itself otherwise.
const itemOf = (src) => src.closest('li')
const parentOf = (li) => li.parentElement.closest('li.folder, #lib')

/** The dragged items, without those already inside another dragged one (they travel with it). */
const itemsOf = (sources) => sources.map(itemOf).filter((li, _, all) => !all.some((o) => o !== li && o.contains(li)))

const drag = createDrag(lib, {
  // A finger holds one, taps of another finger add the rest.
  multiple: true,
  // Folders accept everything except where the item already is, itself and what it contains.
  accept(src, dst) {
    const item = itemOf(src)
    return dst !== parentOf(item) && !item.contains(dst)
  },
  data: (src) => ({ id: itemOf(src).dataset.id }),
  scroll: { zone: 60, speed: 18 },
  onOpen: ({ target }) => { if (target.matches('li.folder')) target.setAttribute('data-open', ''); say('Opened ' + target.querySelector('.name').textContent) },
  onDrop({ sources, target }) {
    const moved = itemsOf(sources)
    const into = target.id === 'lib' ? lib : target.querySelector(':scope > ul.children')
    into.append(...moved)
    if (target.matches('li.folder')) target.setAttribute('data-open', '')
    refreshCounts()
    say(`${moved.map((li) => li.dataset.id).join(', ')} → ${target.id === 'lib' ? 'root' : target.dataset.id}`)
  },
  onCancel: ({ reason }) => say(`Cancelled (${reason}).`),
  onHoldProgress: ({ source, progress, phase }) => {
    source.style.setProperty('--hold', phase === 'end' ? '0' : String(progress))
  },
})
window.drag = drag
