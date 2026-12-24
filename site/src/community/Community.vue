<template>
  <div class="s-home d-page c-page">
    <header class="d-top">
      <a class="d-brand c-brand" href="../" :aria-label="fr ? 'Retour à la page GestureOS × mastok' : 'Back to the GestureOS × mastok page'">
        <ArrowLeft :size="18" aria-hidden="true" /><b>GestureOS</b><i>×</i><b>mastok</b>
      </a>
      <div class="s-header__tools">
        <div class="s-langs" role="group" :aria-label="t.language">
          <button v-for="l in LOCALES" :key="l" type="button" :aria-pressed="locale === l" :lang="l" @click="setLocale(l)">{{ l.toUpperCase() }}</button>
        </div>
      </div>
    </header>

    <main>
      <section class="d-hero g-dots g-fade">
        <h1>{{ fr ? 'Communauté' : 'Community' }}</h1>
        <p>{{ fr
          ? 'Des applications faites avec la bibliothèque par d’autres personnes, que vous ajoutez à votre propre écran avec un seul register.'
          : 'Applications made with the library by other people, that you add to your own screen with one register.' }}</p>
      </section>

      <Projects />

      <section id="examples" class="d-try c-examples">
        <h2>{{ fr ? 'Exemples à copier' : 'Examples to copy' }}</h2>
        <p>{{ fr
          ? 'Voici deux petits écrans reliés, inspirés du mur de HomeSku. Vous pouvez y déplacer les widgets, ouvrir une application ou envoyer le post-it d’un écran à l’autre, et le code de chaque partie est assez court pour être repris dans votre projet.'
          : 'Here are two small linked screens, inspired by HomeSku’s wall. You can move their widgets around, open an application or send the sticky note from one to the other, and the code of each part is short enough to reuse in your own project.' }}</p>
        <div class="c-live"><DemoBoundary :load="walls" /></div>
        <ul class="c-sources">
          <li v-for="s in SOURCES" :key="s.file">
            <a class="c-link" :href="`${REPO}/blob/main/site/src/community/${s.file}`" target="_blank" rel="noopener">
              {{ fr ? 'Code :' : 'Source:' }} {{ tr(s) }}<ArrowUpRight :size="16" aria-hidden="true" />
            </a>
          </li>
        </ul>
      </section>

      <NpmList />
      <MakeYours />
    </main>

    <footer class="c-foot">
      <a class="c-link" href="../"><ArrowLeft :size="16" aria-hidden="true" />{{ fr ? 'Retour à l’accueil' : 'Back to the main page' }}</a>
      <a class="c-link" :href="REPO" target="_blank" rel="noopener">GitHub<ArrowUpRight :size="16" aria-hidden="true" /></a>
    </footer>

    <div class="d-tools">
      <button type="button" class="s-btn s-btn--icon" :aria-label="theme === 'dark' ? t.toLight : t.toDark" @click="setTheme(theme === 'dark' ? 'light' : 'dark')">
        <Sun v-if="theme === 'dark'" :size="16" aria-hidden="true" /><Moon v-else :size="16" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, watchEffect, type Component } from 'vue'
import { ArrowLeft, ArrowUpRight, Moon, Sun } from '@lucide/vue'
import DemoBoundary from '../shell/DemoBoundary.vue'
import { t, tr } from '../shell/i18n'
import { locale, setLocale, setTheme, theme } from '../shell/prefs'
import { REPO } from './links'
import MakeYours from './MakeYours.vue'
import NpmList from './NpmList.vue'
import Projects from './Projects.vue'

const LOCALES = ['fr', 'en'] as const
const fr = computed(() => locale.value === 'fr')
const SOURCES = [
  { file: 'apps/clock.ts', fr: 'l’horloge', en: 'the clock' },
  { file: 'apps/timer.ts', fr: 'le minuteur', en: 'the timer' },
  { file: 'apps/drift.ts', fr: 'la dérive', en: 'drift' },
  { file: 'walls/page.ts', fr: 'la page de widgets', en: 'the page of widgets' },
  { file: 'walls/Widget.vue', fr: 'un widget', en: 'a widget' },
  { file: 'walls/longPress.ts', fr: 'l’appui long', en: 'the long press' },
  { file: 'walls/link.ts', fr: 'les post-its reliés', en: 'the linked notes' },
  { file: 'walls/Screen.vue', fr: 'un écran', en: 'a screen' },
  { file: 'Walls.vue', fr: 'les deux écrans', en: 'the two screens' },
]

// Loaded apart: the page shows before the real components are there.
const walls = () => import('./Walls.vue').then((m) => m.default as Component)

watchEffect(() => (document.title = `${fr.value ? 'Communauté' : 'Community'} · GestureOS`))
// The sections are not there when the browser first looks for the one in the address.
onMounted(() => location.hash && document.getElementById(location.hash.slice(1))?.scrollIntoView())
</script>
