<!-- One screen: a page of tiles (`MHome`), the applications in front of it (`MAppStage`) and its sticky notes (`MNotes`). -->
<template>
  <section class="c-screen" :aria-label="name" @keydown.esc="editing = false">
    <header class="c-screen__bar">
      <h3>{{ name }}</h3>
      <button type="button" class="s-btn s-btn--icon c-fade" :class="{ 'c-fade--away': front !== 'drift' || still }"
        :disabled="front !== 'drift' || still" :aria-label="paused ? t.play : t.pause" @click="paused = !paused">
        <Play v-if="paused" :size="18" aria-hidden="true" /><Pause v-else :size="18" aria-hidden="true" />
      </button>
      <span class="c-fade" :class="{ 'c-fade--away': covered }" :inert="covered">
        <MNoteButton :notes="link.notes" @note="(note) => layer?.focus(note.id)" />
      </span>
      <span class="c-screen__swap">
        <button ref="homeButton" type="button" class="s-btn c-fade" :class="{ 'c-fade--away': !front }" :disabled="!front" @click="goHome">
          <House :size="18" aria-hidden="true" />{{ fr ? 'Accueil' : 'Home' }}
        </button>
        <button type="button" class="s-btn c-fade" :class="{ 'c-fade--away': !!front }" :disabled="!!front" @click="editing = !editing">
          <Check v-if="editing" :size="18" aria-hidden="true" /><LayoutGrid v-else :size="18" aria-hidden="true" />
          {{ editing ? (fr ? 'Terminé' : 'Done') : fr ? 'Arranger' : 'Arrange' }}
        </button>
      </span>
    </header>

    <div ref="body" class="c-screen__body">
      <!-- The edges of the screen: they light when a note is dragged towards the other one. No sound on a web page. -->
      <MHandoffSpatial :handoff="link.handoff" :spatial="link.spatial" :feedback="false" :pairing="false">
        <div class="c-screen__page" @pointerdown="press.down" @contextmenu="onMenu">
          <MHome v-model:editing="editing" :nav="false" :pager="false" :choices="offered" :icons="iconOf" :tile-name="tileName">
            <template #widget="{ tile }">
              <Widget :apps="apps" :tile="tile" :live="front === null" />
            </template>
          </MHome>
          <MAppStage :zoom-origin="iconInThisScreen" />
          <div ref="notesHost" class="c-screen__notes" :class="{ 'c-screen__notes--away': covered }" :inert="covered"></div>
        </div>
      </MHandoffSpatial>
      <MNotes ref="layer" :notes="link.notes" :handoff="link.handoff" :spatial="link.spatial" :host="notesHost" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type Component } from 'vue'
import { Check, Clock, House, LayoutGrid, Pause, Play, Plus, Settings, Sparkles, Timer, X } from '@lucide/vue'
import { provideApps } from 'gesture-os/apps/vue'
import { provideHome } from 'gesture-os/home/vue'
import { MAppStage } from 'mastok/apps'
import { MHandoffSpatial } from 'mastok/handoff'
import { MHome } from 'mastok/home'
import { MNoteButton, MNotes, MNOTES_TEXTS_EN, MNOTES_TEXTS_FR, provideMNotesTexts } from 'mastok/notes'
import { t } from '../../shell/i18n'
import { locale } from '../../shell/prefs'
import { still } from '../../stage/beats'
import type { LinkedScreen } from './link'
import { longPress } from './longPress'
import { APP_NAMES, APPS, choices, firstDoc, LIMITS, SCREEN_NAMES, type ScreenId } from './page'
import Widget from './Widget.vue'

const props = defineProps<{ link: LinkedScreen; other: ScreenId }>()

const ICONS: Record<string, Component> = { clock: Clock, timer: Timer, sparkles: Sparkles, x: X, plus: Plus, check: Check, settings: Settings }
const iconOf = (name: string) => ICONS[name]

const fr = computed(() => locale.value === 'fr')
const name = computed(() => SCREEN_NAMES[props.link.id][locale.value])
const offered = computed(() => choices(locale.value))
// Read out on the remove and resize buttons of a tile.
const tileName = (tile: { ref?: string }) => APP_NAMES[tile.ref!]![locale.value]
const front = ref<string | null>(null)
const editing = ref(false)
const paused = ref(false)
/** The notes step aside under an application, and while the page is arranged. */
const covered = computed(() => editing.value || front.value !== null)

// _ the applications, one registry per screen
const apps = provideApps({
  // The layout size: the zoom from the icon scales the element, and its bounding rectangle with it.
  box: (_run, el) => {
    const width = el?.offsetWidth ?? 0
    const height = el?.offsetHeight ?? 0
    return { width, height, landscape: width >= height }
  },
  // Getters: the applications read the current value.
  services: {
    get locale() { return locale.value },
    get paused() { return paused.value },
  },
})
// A copy each: a screen renames its own when the language changes.
for (const app of APPS) apps.register({ ...app, name: APP_NAMES[app.id]![locale.value] })

// _ the page: the home proposes a change, the application keeps it (here in memory: a reload gives the first page back)
const home = provideHome({ doc: firstDoc(props.link.id), rules: { limits: LIMITS }, apps })
home.on('commit', ({ doc }) => home.setDoc(doc))
const press = longPress(() => !front.value && (editing.value = true))
// A held finger must not open the browser's menu, except in the text of a note.
const onMenu = (e: Event) => !(e.target as Element).closest('textarea') && e.preventDefault()

watch(locale, () => {
  for (const app of APPS) apps.update(app.id, { name: APP_NAMES[app.id]![locale.value] })
})
// A note says which screen it came from, in the language of the moment.
provideMNotesTexts(() => {
  const texts = fr.value ? MNOTES_TEXTS_FR : MNOTES_TEXTS_EN
  const sender = SCREEN_NAMES[props.other][locale.value]
  return { from: sender, noteFromLabel: texts.noteFromLabel.replace('{name}', sender) }
})

// _ elements and focus
const body = ref<HTMLElement>()
const notesHost = ref<HTMLElement | null>(null)
const homeButton = ref<HTMLButtonElement>()
const layer = ref<InstanceType<typeof MNotes>>()
onMounted(() => props.link.setBox(body.value!))

// Both screens have the same applications: without this the zoom could start from the other screen's icon.
const iconInThisScreen = (run: { app: string }) => body.value?.querySelector<HTMLElement>(`[data-ma-icon="${run.app}"] .ma-icon__tile`)

// The focus follows: to the Home button on the way in, back to the icon on the way out.
const offFront = apps.on('front', async (e) => {
  const left = front.value
  front.value = e.front
  if (e.front) {
    paused.value = false
    editing.value = false
  }
  await nextTick()
  if (e.front) homeButton.value?.focus({ preventScroll: true })
  else body.value?.querySelector<HTMLElement>(`[data-ma-icon="${left}"]`)?.focus({ preventScroll: true })
})
const goHome = () => apps.home()

onBeforeUnmount(() => {
  press.cancel()
  offFront()
})
</script>
