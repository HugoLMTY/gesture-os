<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { createApps, elementBox } from 'gesture-os/apps'
import { createSpace, sanitizeSpace, type SpaceRefusal, type SpaceRules } from 'gesture-os/space'
import { MSpacePage } from 'mastok/space'

const apps = createApps({ box: elementBox })
apps.register({
  id: 'notes',
  name: 'Notes',
  icon: 'sticky-note',
  sizes: { min: { width: 240, height: 160 }, initial: { width: 360, height: 280 } },
  mount(el, ctx) {
    const area = document.createElement('textarea')
    area.value = (ctx.state as string | undefined) ?? ''
    el.append(area)
    return { snapshot: () => area.value, unmount: () => area.remove() }
  },
})

const rules: SpaceRules = { sizeOf: (app) => apps.get(app)?.sizes, maxElements: 24 }
const stored = JSON.parse(localStorage.getItem('space') ?? 'null') as { page?: unknown; states?: Record<string, unknown> } | null
const control = (id: string, corner: string, x: number) =>
  ({ id, kind: 'control', control: id, width: null, height: null, at: { to: 'view', corner, x, y: 8 } })
const first = {
  v: 1,
  elements: [
    { id: 'notes', kind: 'window', app: 'notes', at: { to: 'page', corner: 'top-left', x: 24, y: 24 } },
    control('windows', 'bottom-left', 16),             // MSpacePage draws these three by their name
    control('add', 'bottom-left', 160),
    control('layout', 'bottom-right', 16),
  ],
}

const space = createSpace({
  apps,
  rules,
  page: sanitizeSpace(stored?.page ?? first, rules),
  states: stored?.states,
  profile: innerWidth < 600 ? 'phone' : 'desktop',     // phone: a stack with a drawer of windows
})

const status = ref('')
const save = () => {
  try {
    localStorage.setItem('space', JSON.stringify({ page: space.page, states: space.snapshot().states }))
  } catch {
    status.value = 'Could not save the page'
  }
}
space.on('commit', ({ page }) => { space.setPage(page); save() })
addEventListener('pagehide', save)
onBeforeUnmount(() => { removeEventListener('pagehide', save); save(); space.destroy() })

const refused = ({ reason }: { reason: SpaceRefusal }) => { status.value = reason === 'full' ? 'The page is full' : '' }
</script>

<template>
  <div style="height: 100dvh" @keydown.esc="space.cancel()">
    <MSpacePage :space="space" @refused="refused" />
    <p role="status">{{ status }}</p>
  </div>
</template>
