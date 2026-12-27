import type { Brick, Contribution } from '../contract.ts'

const core = `import { attachPager, createPages } from 'gesture-os/pages'

export function startPages(root: HTMLElement) {
  const viewport = root.querySelector<HTMLElement>('.pages-viewport')
  const track = root.querySelector<HTMLElement>('.pages-track')
  const dots = root.querySelector<HTMLElement>('.pages-dots')
  const note = root.querySelector<HTMLElement>('.zone-note')
  if (!viewport || !track || !dots || !note) return

  const sections = Array.from(track.querySelectorAll<HTMLElement>('.pages-page'))
  // One page per section, in the order of the markup.
  const pages = createPages({
    pages: sections.map((section) => ({ id: section.dataset.page ?? '', name: section.getAttribute('aria-label') ?? '' })),
  })
  attachPager(viewport, pages) // drag with a mouse, a finger, a pen

  const buttons = pages.list.map((page) => {
    const dot = document.createElement('button')
    dot.type = 'button'
    dot.className = 'pages-dot'
    dot.setAttribute('aria-label', page.name ?? page.id)
    dot.addEventListener('click', () => pages.go(page.id))
    dots.append(dot)
    return dot
  })

  const render = () => {
    // The track follows the finger while dragging.
    track.style.transform = \`translateX(\${-(pages.index + pages.drag.offset) * 100}%)\`
    track.style.transition = pages.drag.active ? 'none' : ''
    sections.forEach((section, i) => (section.inert = i !== pages.index))
    buttons.forEach((dot, i) => {
      if (i === pages.index) dot.setAttribute('aria-current', 'page')
      else dot.removeAttribute('aria-current')
    })
  }
  pages.on('change', () => {
    render()
    note.textContent = \`Page \${pages.index + 1} of \${pages.list.length}: \${pages.list[pages.index]?.name}.\`
  })
  pages.on('drag', render)
  render()

  root.querySelector('.pages-prev')?.addEventListener('click', () => pages.prev())
  root.querySelector('.pages-next')?.addEventListener('click', () => pages.next())
}`

// The same content in both flavours.
const content = [
  { id: 'today', name: 'Today', lines: ['10:00  Call with Nora', '14:30  Dentist', 'Water the plants'] },
  { id: 'lights', name: 'Lights', lines: ['Kitchen: on, 60 %', 'Desk: off', 'Hallway: on, 20 %'] },
  { id: 'music', name: 'Music', lines: ['Now playing: Slow Morning', 'Next: Harbour Lights', 'Volume: 40 %'] },
]

const vue = `<script setup lang="ts">
import { onMounted, ref, type Component } from 'vue'
import { ChevronLeft, ChevronRight, Lightbulb, Music, Sun } from '@lucide/vue'
import { providePages } from 'gesture-os/pages/vue'
import { MPages, MPagesNav } from 'mastok/pages'

const content = [
${content.map((page) => `  { id: '${page.id}', name: '${page.name}', icon: '${page.id}', lines: [${page.lines.map((line) => `'${line}'`).join(', ')}] },`).join('\n')}
]
const icons: Record<string, Component> = { today: Sun, lights: Lightbulb, music: Music }

// Provided to this zone only: MPages and MPagesNav below read it.
const pages = providePages({ pages: content.map(({ id, name, icon }) => ({ id, name, icon })) })
const note = ref('Drag the page sideways, or press a dot.')
const linesOf = (id: string) => content.find((page) => page.id === id)?.lines ?? []

onMounted(() => {
  pages.on('change', () => {
    note.value = \`Page \${pages.index + 1} of \${pages.list.length}: \${pages.list[pages.index]?.name}.\`
  })
})
</script>

<template>
  <section class="zone" id="pages">
    <h2>Pages</h2>
    <div class="zone-body">
      <div class="pages-app">
        <div class="pages-viewport">
          <MPages>
            <template #default="{ page }">
              <div class="pages-page">
                <h3>{{ page.name }}</h3>
                <p v-for="line in linesOf(page.id)" :key="line">{{ line }}</p>
              </div>
            </template>
          </MPages>
        </div>
        <div class="pages-bar">
          <button type="button" class="pages-prev" aria-label="Previous page" @click="pages.prev()"><ChevronLeft :size="20" aria-hidden="true" /></button>
          <MPagesNav :icons="(name) => icons[name]" />
          <button type="button" class="pages-next" aria-label="Next page" @click="pages.next()"><ChevronRight :size="20" aria-hidden="true" /></button>
        </div>
      </div>
    </div>
    <p class="zone-note" role="status">{{ note }}</p>
  </section>
</template>`

// user-select: a mouse drag over the text must move the page, not select it.
const shared = `.pages-app {
  position: absolute;
  inset: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.pages-viewport {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--background);
  user-select: none;
  -webkit-user-select: none;
}

.pages-page {
  box-sizing: border-box;
  height: 100%;
  padding: 16px 20px;
  overflow: hidden;
}

.pages-page h3 {
  margin: 0 0 8px;
}

.pages-page p {
  margin: 0;
  padding: 10px 0;
  border-bottom: 1px solid var(--border);
}

.pages-bar {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.pages-prev,
.pages-next {
  display: grid;
  place-items: center;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--card);
  color: var(--foreground);
  cursor: pointer;
}`

const coreCss = `${shared}

.pages-track {
  display: flex;
  height: 100%;
  transition: transform 0.3s ease;
}

.pages-track > .pages-page {
  flex: 0 0 100%;
}

.pages-dots {
  display: flex;
}

.pages-dot {
  display: grid;
  place-items: center;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.pages-dot::before {
  content: '';
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--muted-foreground);
  opacity: 0.5;
}

.pages-dot[aria-current='page']::before {
  background: var(--primary);
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .pages-track {
    transition: none;
  }
}`

const markup = `<section class="zone" id="pages">
  <h2>Pages</h2>
  <div class="zone-body">
    <div class="pages-app">
      <div class="pages-viewport">
        <div class="pages-track">
${content
  .map(
    (page) => `          <div class="pages-page" data-page="${page.id}" aria-label="${page.name}">
            <h3>${page.name}</h3>
${page.lines.map((line) => `            <p>${line}</p>`).join('\n')}
          </div>`,
  )
  .join('\n')}
        </div>
      </div>
      <div class="pages-bar">
        <button type="button" class="pages-prev" aria-label="Previous page">‹</button>
        <div class="pages-dots"></div>
        <button type="button" class="pages-next" aria-label="Next page">›</button>
      </div>
    </div>
  </div>
  <p class="zone-note" role="status">Drag the page sideways, or press a dot.</p>
</section>`

const tryIt = ['Pages: drag the page sideways with a finger or the mouse, or press a dot or an arrow: the line under it names the page.']

const brick: Brick = {
  id: 'pages',
  title: { en: 'Pages', fr: 'Pages' },
  summary: {
    en: 'Pages side by side that you swipe, with their dots.',
    fr: 'Des pages côte à côte que l’on fait glisser, avec leurs points de repère.',
  },
  family: 'surfaces',
  module: 'pages',
  guide: 'pages.md',
  core: (): Contribution => ({
    files: [{ path: 'src/pages.ts', code: core, lang: 'ts' }],
    imports: ["import { startPages } from './pages'"],
    start: ["const pagesZone = document.querySelector<HTMLElement>('#pages')", 'if (pagesZone) startPages(pagesZone)'],
    markup,
    css: coreCss,
    tryIt,
  }),
  mastok: (): Contribution => ({
    files: [{ path: 'src/zones/PagesZone.vue', code: vue, lang: 'vue' }],
    dependencies: { '@lucide/vue': '^1.0.0' },
    imports: ["import PagesZone from './zones/PagesZone.vue'"],
    markup: '<PagesZone />',
    css: shared,
    tryIt,
  }),
}

export default brick
