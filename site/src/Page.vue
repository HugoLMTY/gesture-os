<template>
  <div class="s-home d-page">
    <header class="d-top">
      <span class="d-brand"><b>GestureOS</b><i>×</i><b>mastok</b></span>
      <div class="s-header__tools">
        <a class="d-gh" href="https://github.com/HugoLMTY/gesture-os" target="_blank" rel="noopener">GitHub<ArrowUpRight :size="16" aria-hidden="true" /></a>
        <div class="s-langs" role="group" :aria-label="t.language">
          <button v-for="l in LOCALES" :key="l" type="button" :aria-pressed="locale === l" :lang="l" @click="setLocale(l)">{{ l.toUpperCase() }}</button>
        </div>
      </div>
    </header>

    <main>
      <section class="d-hero">
        <h1>{{ fr ? 'Vos écrans, à portée de main.' : 'Your screens, within reach.' }}</h1>
        <p>{{ fr
          ? 'Attraper une fenêtre, la lancer vers l’écran d’à côté, tourner une page sans rien toucher. GestureOS comprend le geste, mastok lui donne une forme.'
          : 'Grab a window, throw it to the next screen, turn a page without touching a thing. GestureOS understands the gesture, mastok gives it a shape.' }}</p>
        <div class="d-actions">
          <a class="d-cta" href="#try" @click.prevent="go('try')">{{ fr ? 'Essayer tout de suite' : 'Try it now' }}</a>
          <a class="d-cta d-cta--quiet" href="#day" @click.prevent="go('day')">{{ fr ? 'Voir la journée' : 'See the day' }}</a>
        </div>
        <Stage :scene="HeroScene" :beats="['see', 'reach', 'lift', 'throw', 'land', 'rest', 'back']" rest="lift" />
      </section>

      <section class="d-inputs">
        <h2>{{ fr ? 'Le même geste, avec ce que vous avez sous la main.' : 'The same gesture, with whatever is at hand.' }}</h2>
        <p>{{ fr ? 'Une souris, un doigt, un stylet, une manette, ou rien du tout.' : 'A mouse, a finger, a pen, a gamepad, or nothing at all.' }}</p>
        <Stage :scene="InputsScene" :beats="['mouse', 'finger', 'pen', 'pad', 'hand']" rest="hand" />
      </section>

      <section id="day" class="d-day" tabindex="-1" :aria-label="fr ? 'Une journée' : 'A day'">
        <article v-for="m in DAY" :key="m.hour" class="d-moment">
          <div class="d-moment__text">
            <p class="d-hour"><time>{{ m.hour }}</time>{{ tr(m.place) }}</p>
            <h2>{{ tr(m.title) }}</h2>
            <p>{{ tr(m.text) }}</p>
          </div>
          <Stage :scene="m.scene" :beats="m.beats" :rest="m.rest" :close="m.close" />
        </article>
        <p class="d-honest">{{ fr
          ? 'Des scènes imaginées pour donner des idées. Les gestes existent déjà dans GestureOS et mastok ; ces applications, elles, restent à inventer.'
          : 'Scenes imagined to give you ideas. The gestures already exist in GestureOS and mastok; these applications are yours to invent.' }}</p>
      </section>

      <Themes />

      <section id="try" class="d-try" tabindex="-1">
        <h2>{{ fr ? 'À vous. Attrapez une fenêtre.' : 'Your turn. Grab a window.' }}</h2>
        <p>{{ fr
          ? 'Ici, plus de dessin : ce sont les vrais composants. Déplacez, agrandissez, repliez. Une fenêtre fermée se rouvre depuis la barre du bas.'
          : 'No more drawings: these are the real components. Move, resize, fold. A closed window opens again from the bottom bar.' }}</p>
        <div class="d-live" :class="{ 'd-live--themed': chosen }" :style="liveStyle"><DemoBoundary :key="`f-${locale}`" :load="windows" /></div>
        <h3>{{ fr ? 'Puis envoyez une vue à l’écran voisin.' : 'Then send a view to the screen next door.' }}</h3>
        <p>{{ fr ? 'Tirez le bouton rond jusqu’au bord. Le second écran est simulé dans la page.' : 'Drag the round button to the edge. The second screen is simulated in the page.' }}</p>
        <div class="d-live" :class="{ 'd-live--themed': chosen }" :style="liveStyle"><DemoBoundary :key="`h-${locale}`" :load="handoff" /></div>
      </section>

      <Developers />

      <section class="d-facts">
        <article v-for="f in facts" :key="f.title"><h3>{{ f.title }}</h3><p>{{ f.text }}</p></article>
      </section>

      <section class="d-end">
        <h2>{{ fr ? 'Et vous, vous en feriez quoi ?' : 'What would you make with it?' }}</h2>
        <div class="d-actions">
          <a class="d-cta" href="https://github.com/HugoLMTY/gesture-os" target="_blank" rel="noopener">GestureOS · GitHub</a>
          <a class="d-cta d-cta--quiet" href="https://hugolmty.github.io/mastok/" target="_blank" rel="noopener">{{ fr ? 'Les composants mastok' : 'The mastok components' }}</a>
          <a class="d-cta d-cta--quiet" href="https://www.npmjs.com/package/gesture-os" target="_blank" rel="noopener">GestureOS · npm</a>
          <a class="d-cta d-cta--quiet" href="https://hugolmty.github.io/anubis-ui/" target="_blank" rel="noopener">AnubisUI</a>
        </div>
      </section>
    </main>

    <footer class="d-foot">
      <a href="https://improba.fr/" target="_blank" rel="noopener">{{ fr ? 'Propulsé par Improba' : 'Powered by Improba' }}</a>
    </footer>

    <div class="d-tools">
      <button type="button" class="s-btn s-btn--icon" :aria-label="theme === 'dark' ? t.toLight : t.toDark" @click="setTheme(theme === 'dark' ? 'light' : 'dark')">
        <Sun v-if="theme === 'dark'" :size="16" aria-hidden="true" /><Moon v-else :size="16" aria-hidden="true" />
      </button>
      <button v-if="!still" type="button" class="s-btn d-pause" @click="paused = !paused">
        <Play v-if="paused" :size="16" aria-hidden="true" /><Pause v-else :size="16" aria-hidden="true" />
        <span class="s-sr">{{ paused ? t.play : t.pause }}</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, type Component } from 'vue'
import { ArrowUpRight, Moon, Pause, Play, Sun } from '@lucide/vue'
import Developers from './dev/Developers.vue'
import DemoBoundary from './shell/DemoBoundary.vue'
import { t, tr } from './shell/i18n'
import { locale, setLocale, setTheme, theme } from './shell/prefs'
import { paused, still } from './stage/beats'
import Stage from './stage/Stage.vue'
import { DAY } from './content'
import Themes from './themes/Themes.vue'
import { chosen, liveStyle } from './themes/state'
import HeroScene from './scenes/HeroScene.vue'
import InputsScene from './scenes/InputsScene.vue'

const LOCALES = ['fr', 'en'] as const
const fr = computed(() => locale.value === 'fr')

// Loaded apart: the page shows before the real components are there.
const windows = () => import('./demos/Windows.vue').then((m) => m.default as Component)
const handoff = () => import('./demos/Handoff.vue').then((m) => m.default as Component)

function go(id: string) {
  const target = document.getElementById(id)
  target?.scrollIntoView({ behavior: still.value ? 'instant' : 'smooth' })
  target?.focus({ preventScroll: true })
}

const facts = computed(() =>
  fr.value
    ? [
        { title: 'Dans un simple navigateur', text: 'Ordinateur, tablette, téléphone, écran au mur : une page web suffit. Pour la main nue, il faut une caméra.' },
        { title: 'La caméra garde ses images', text: 'Elles sont lues sur place, puis oubliées. Aucune ne quitte la page.' },
        { title: 'Jamais un seul chemin', text: 'Le geste peut aussi être un clic ou une touche. On choisit ce qui convient à chacun.' },
        { title: 'Libre et gratuit', text: 'GestureOS, mastok et AnubisUI sont sous licence MIT. Prenez, changez, partagez.' },
      ]
    : [
        { title: 'In a plain browser', text: 'Computer, tablet, phone, screen on the wall: a web page is enough. Bare hands need a camera.' },
        { title: 'The camera keeps its pictures', text: 'They are read on the spot, then forgotten. None of them leaves the page.' },
        { title: 'Never just one way', text: 'A gesture can also be a click or a key. Pick what suits each person.' },
        { title: 'Free and open', text: 'GestureOS, mastok and AnubisUI are under the MIT licence. Take, change, share.' },
      ],
)
</script>
