<template>
  <button type="button" class="s-skip" @click="main?.focus()">{{ t.skip }}</button>

  <header class="s-header">
    <a class="s-mark" href="#/" :aria-label="t.home">
      <img :src="favicon" alt="" width="24" height="24" />
      <span class="s-mark__name">GestureOS</span>
      <span class="s-mark__label">{{ t.reference }}</span>
    </a>
    <span v-if="api.version" class="s-version">v{{ api.version }}</span>

    <SearchField v-if="wide" ref="search" class="s-header__search" />

    <div class="s-header__tools">
      <template v-if="wide">
        <a class="s-link" href="#/sandbox" :aria-current="route.view === 'sandbox' ? 'page' : undefined">{{ t.sandbox }}</a>
        <a class="s-link" href="../">{{ t.site }}</a>
        <a class="s-link" href="../community/">{{ t.community }}</a>
      </template>
      <div class="s-langs" role="group" :aria-label="t.language">
        <button v-for="l in LOCALES" :key="l" type="button" :aria-pressed="locale === l" :lang="l" @click="setLocale(l)">
          {{ l.toUpperCase() }}
        </button>
      </div>
      <button
        type="button"
        class="s-btn s-btn--icon"
        :aria-label="theme === 'dark' ? t.toLight : t.toDark"
        :title="theme === 'dark' ? t.toLight : t.toDark"
        @click="setTheme(theme === 'dark' ? 'light' : 'dark')"
      >
        <Sun v-if="theme === 'dark'" :size="18" aria-hidden="true" />
        <Moon v-else :size="18" aria-hidden="true" />
      </button>
      <a class="s-btn s-btn--icon s-github" :href="REPOSITORY" target="_blank" rel="noopener" :aria-label="t.github" :title="t.github">
        <span>GitHub</span>
        <ExternalLink :size="15" aria-hidden="true" />
      </a>
      <button v-if="!wide" type="button" class="s-btn s-btn--icon" :aria-label="t.openList" aria-haspopup="dialog" @click="openDrawer">
        <List :size="20" aria-hidden="true" />
      </button>
    </div>
  </header>

  <div class="s-layout">
    <main ref="main" class="s-main" tabindex="-1">
      <Trail v-if="route.view === 'module' || route.view === 'symbol'" />
      <ModuleView v-if="route.view === 'module'" :key="route.module.id" :module="route.module" />
      <SymbolView
        v-else-if="route.view === 'symbol'"
        :key="`${route.module.id}/${route.symbol.name}`"
        :module="route.module"
        :symbol="route.symbol"
      />
      <HomeView v-else-if="route.view === 'home'" />
      <SandboxView v-else-if="route.view === 'sandbox'" />
      <MissingView v-else />
    </main>
    <aside v-if="wide" ref="aside" class="s-aside">
      <SideList />
    </aside>
  </div>

  <!-- A modal dialog: the page behind is inert and Escape closes it. -->
  <dialog v-if="!wide" ref="drawer" class="s-drawer" :aria-label="t.modules" @click="onBackdrop" @keydown.tab="trap">
    <div class="s-drawer__panel">
      <div class="s-drawer__head">
        <SearchField ref="search" @opened="closeDrawer" />
        <button type="button" class="s-btn s-btn--icon" :aria-label="t.close" @click="closeDrawer">
          <X :size="20" aria-hidden="true" />
        </button>
      </div>
      <div class="s-drawer__links" @click="onListClick">
        <a class="s-btn" href="#/sandbox" :aria-current="route.view === 'sandbox' ? 'page' : undefined">{{ t.sandbox }}</a>
        <a class="s-btn" href="../">{{ t.site }}</a>
        <a class="s-btn" href="../community/">{{ t.community }}</a>
        <a class="s-btn" :href="REPOSITORY" target="_blank" rel="noopener">GitHub<ExternalLink :size="15" aria-hidden="true" /></a>
      </div>
      <div ref="drawerBody" class="s-drawer__body" @click="onListClick">
        <SideList />
      </div>
    </div>
  </dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, watchEffect } from 'vue'
import { ExternalLink, List, Moon, Sun, X } from '@lucide/vue'
import { locale, setLocale, setTheme, theme } from '../shell/prefs'
import { t } from './i18n'
import SearchField from './parts/SearchField.vue'
import SideList from './parts/SideList.vue'
import Trail from './parts/Trail.vue'
import { api, REPOSITORY } from './registry'
import { route } from './route'
import HomeView from './views/HomeView.vue'
import MissingView from './views/MissingView.vue'
import ModuleView from './views/ModuleView.vue'
import SandboxView from './views/SandboxView.vue'
import SymbolView from './views/SymbolView.vue'

const LOCALES = ['fr', 'en'] as const
// Relative: the site may be served from a sub-folder.
const favicon = '../favicon.svg'

const media = matchMedia('(min-width: 1100px)')
const wide = ref(media.matches)
const onMedia = () => (wide.value = media.matches)

const main = ref<HTMLElement>()
const aside = ref<HTMLElement>()
const drawer = ref<HTMLDialogElement>()
const drawerBody = ref<HTMLElement>()
const search = ref<InstanceType<typeof SearchField>>()

function openDrawer() {
  drawer.value?.showModal()
  reveal(drawerBody.value)
}
const closeDrawer = () => drawer.value?.close()

const onBackdrop = (event: MouseEvent) => event.target === drawer.value && closeDrawer()
// Also closes on the link of the current page, which changes no route.
const onListClick = (event: MouseEvent) => (event.target as HTMLElement).closest('a') && closeDrawer()

function trap(event: KeyboardEvent) {
  const items = [...drawer.value!.querySelectorAll<HTMLElement>('a[href], button, input')]
  const edge = event.shiftKey ? items[0] : items[items.length - 1]
  if (document.activeElement !== edge) return
  event.preventDefault()
  items[event.shiftKey ? items.length - 1 : 0]?.focus()
}

function onKey(event: KeyboardEvent) {
  if (event.key !== '/' || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
  if ((event.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')) return
  event.preventDefault()
  if (!wide.value) openDrawer()
  search.value?.focus()
}

/** Keeps the current entry of the list in sight, without moving the page. */
function reveal(box = aside.value) {
  const item = box?.querySelector<HTMLElement>('[aria-current]')
  if (!box || !item) return
  const top = item.getBoundingClientRect().top - box.getBoundingClientRect().top
  if (top < 0 || top > box.clientHeight - item.offsetHeight) box.scrollTop += top - box.clientHeight / 2
}

const title = computed(() => {
  const at = route.value
  if (at.view === 'symbol') return `${at.symbol.name} · GestureOS`
  if (at.view === 'module') return `${at.module.path} · GestureOS`
  if (at.view === 'sandbox') return `${t.value.sandbox} · GestureOS`
  if (at.view === 'missing') return `${t.value.notFound} · GestureOS`
  return `${t.value.title} · GestureOS`
})
watchEffect(() => (document.title = title.value))

watch(route, async (at) => {
  closeDrawer()
  // An address that leads to a card: the module's page scrolls there itself.
  if (at.view === 'module' && at.example) return
  scrollTo({ top: 0, behavior: 'instant' })
  await nextTick()
  main.value?.focus({ preventScroll: true })
  reveal()
})

onMounted(() => {
  media.addEventListener('change', onMedia)
  addEventListener('keydown', onKey)
  reveal()
})
onBeforeUnmount(() => {
  media.removeEventListener('change', onMedia)
  removeEventListener('keydown', onKey)
})
</script>
