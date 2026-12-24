<!-- The house examples on a real host: `createApps`, `MAppStage` and three `MAppIcon`, from the published packages. -->
<template>
  <div class="c-stage">
    <div class="c-stage__bar">
      <button ref="homeButton" type="button" class="s-btn c-stage__home" :class="{ 'c-stage__home--away': !front }" :disabled="!front" @click="goHome">
        <House :size="16" aria-hidden="true" />{{ fr ? 'Accueil' : 'Home' }}
      </button>
      <strong class="c-stage__title" aria-live="polite">{{ title }}</strong>
      <button type="button" class="s-btn s-btn--icon c-stage__pause" :class="{ 'c-stage__pause--away': front !== 'drift' || still }"
        :disabled="front !== 'drift' || still" :aria-label="paused ? t.play : t.pause" @click="paused = !paused">
        <Play v-if="paused" :size="16" aria-hidden="true" /><Pause v-else :size="16" aria-hidden="true" />
      </button>
    </div>
    <div ref="screen" class="c-stage__screen">
      <div class="c-stage__launcher" :inert="front !== null">
        <div class="c-stage__icons">
          <MAppIcon v-for="app in shown" :key="app.id" :app="app" :icons="iconOf" :size="72" @open="open($event.id)" />
        </div>
        <p>{{ fr ? 'Touchez une icône. Le bouton Accueil met l’application en pause sans la fermer.' : 'Tap an icon. The Home button pauses the application without closing it.' }}</p>
      </div>
      <MAppStage />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, type Component } from 'vue'
import { Clock, House, Pause, Play, Sparkles, Timer } from '@lucide/vue'
import { MAppIcon, MAppStage } from 'mastok/apps'
import type { AppDefinition } from 'gesture-os/apps'
import { provideApps } from 'gesture-os/apps/vue'
import { t } from '../shell/i18n'
import { locale } from '../shell/prefs'
import { still } from '../stage/beats'
import { clock } from './apps/clock'
import { drift } from './apps/drift'
import { timer } from './apps/timer'

const ICONS: Record<string, Component> = { clock: Clock, timer: Timer, sparkles: Sparkles }
const iconOf = (name: string) => ICONS[name]
const NAMES: Record<string, { en: string; fr: string }> = {
  clock: { en: 'Clock', fr: 'Horloge' },
  timer: { en: 'Timer', fr: 'Minuteur' },
  drift: { en: 'Drift', fr: 'Dérive' },
}

const fr = computed(() => locale.value === 'fr')
const paused = ref(false)

// Made here, so destroyed with this component.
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
const definitions = [clock, timer, drift] as AppDefinition[]
for (const definition of definitions) apps.register(definition)

const shown = computed(() => definitions.map((d) => ({ id: d.id, icon: d.icon, name: NAMES[d.id]![locale.value] })))
const front = ref<string | null>(null)
apps.on('front', (e) => (front.value = e.front))
const title = computed(() => (front.value ? NAMES[front.value]![locale.value] : fr.value ? 'Trois exemples' : 'Three examples'))

const homeButton = ref<HTMLButtonElement>()
const screen = ref<HTMLElement>()

// The focus follows: to the Home button on the way in, back to the icon on the way out.
async function open(id: string) {
  paused.value = false
  void apps.open(id)
  await nextTick()
  homeButton.value?.focus({ preventScroll: true })
}
async function goHome() {
  const left = front.value
  apps.home()
  await nextTick()
  screen.value?.querySelector<HTMLElement>(`[data-ma-icon="${left}"]`)?.focus({ preventScroll: true })
}
</script>
