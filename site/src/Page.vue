<template>
  <div v-rise class="s-home d-page">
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
      <section v-parallax="'hero'" class="d-hero g-dots g-fade">
        <p class="d-kicker">{{ fr ? 'La bibliothèque d’interaction du web' : 'The web interaction library' }}</p>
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
        <Inputs />
      </section>

      <Beyond />

      <Day />

      <Themes />

      <section id="try" class="d-try" tabindex="-1">
        <h2>{{ fr ? 'À vous. Attrapez une fenêtre.' : 'Your turn. Grab a window.' }}</h2>
        <p>{{ fr
          ? 'Ici, plus de dessin : ce sont les vrais composants. Déplacez, agrandissez, repliez. Une fenêtre fermée se rouvre depuis la barre du bas.'
          : 'No more drawings: these are the real components. Move, resize, fold. A closed window opens again from the bottom bar.' }}</p>
        <div class="d-live" :class="{ 'd-live--themed': chosen }"><DemoBoundary :key="`f-${locale}`" :load="windows" /></div>
        <h3 id="handoff" tabindex="-1">{{ fr ? 'Puis envoyez une vue à l’écran voisin.' : 'Then send a view to the screen next door.' }}</h3>
        <p>{{ fr ? 'Tirez le bouton rond jusqu’au bord. Le second écran est simulé dans la page.' : 'Drag the round button to the edge. The second screen is simulated in the page.' }}</p>
        <div class="d-live" :class="{ 'd-live--themed': chosen }"><DemoBoundary :key="`h-${locale}`" :load="handoff" /></div>
        <div class="d-mastok">
          <div>
            <h3>mastok</h3>
            <p>{{ fr
              ? 'Les fenêtres et le passage d’un écran à l’autre, juste au-dessus, viennent de mastok\u00a0: une bibliothèque Vue qui donne une forme aux gestes.'
              : 'The windows and the move from one screen to the other, just above, come from mastok: a Vue library that gives gestures a shape.' }}</p>
          </div>
          <a class="d-cta d-cta--out" href="https://mastok.gesture-os.com/" target="_blank" rel="noopener">
            {{ fr ? 'Voir les composants mastok' : 'See the mastok components' }}<ArrowUpRight :size="18" aria-hidden="true" />
          </a>
        </div>
      </section>

      <Built />

      <Developers />

      <section class="d-facts">
        <article v-for="f in facts" :key="f.title"><h3>{{ f.title }}</h3><p>{{ f.text }}</p></article>
      </section>

      <section class="d-end">
        <h2>{{ fr ? 'Et vous, vous en feriez quoi ?' : 'What would you make with it?' }}</h2>
        <div class="d-actions">
          <a class="d-cta" href="https://github.com/HugoLMTY/gesture-os" target="_blank" rel="noopener">GestureOS · GitHub</a>
          <a class="d-cta d-cta--quiet" href="https://mastok.gesture-os.com/" target="_blank" rel="noopener">{{ fr ? 'Les composants mastok' : 'The mastok components' }}</a>
          <a class="d-cta d-cta--quiet" href="https://www.npmjs.com/package/gesture-os" target="_blank" rel="noopener">GestureOS · npm</a>
          <a class="d-cta d-cta--quiet" href="https://hugolmty.github.io/anubis-ui/" target="_blank" rel="noopener">AnubisUI</a>
          <a class="d-cta d-cta--quiet" href="./community/">{{ fr ? 'Communauté' : 'Community' }}</a>
          <a class="d-cta d-cta--quiet" href="https://github.com/HugoLMTY/gesture-os/discussions" target="_blank" rel="noopener">Discussions</a>
        </div>
      </section>
    </main>

    <!-- Not `d-foot`: a drawn monitor's stand has that class (inputs.scss). -->
    <footer class="d-credits">
      <!-- One child, so the signature rises as one block (`v-rise`). -->
      <div class="d-credits__line">
        <span class="d-credits__label">{{ fr ? 'Propulsé par' : 'Powered by' }}</span>
        <div class="d-credits__pair">
          <component
            :is="c.href ? 'a' : 'span'"
            v-for="c in credits"
            :key="c.name"
            class="d-credits__one"
            :href="c.href"
            :target="c.href ? '_blank' : undefined"
            :rel="c.href ? 'noopener' : undefined"
          >
            <component :is="c.mark" class="d-credits__mark" />
            <span>{{ c.name }}</span>
          </component>
        </div>
      </div>
    </footer>

    <div class="d-tools">
      <button type="button" class="s-btn s-btn--icon" :aria-label="pageMode === 'dark' ? t.toLight : t.toDark" @click="toggleMode">
        <Sun v-if="pageMode === 'dark'" :size="16" aria-hidden="true" /><Moon v-else :size="16" aria-hidden="true" />
      </button>
      <button v-if="!still" type="button" class="s-btn d-pause" @click="paused = !paused">
        <Play v-if="paused" :size="16" aria-hidden="true" /><Pause v-else :size="16" aria-hidden="true" />
        <span class="s-sr">{{ paused ? t.play : t.pause }}</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, watch, type Component } from 'vue'
import { ArrowUpRight, Moon, Pause, Play, Sun } from '@lucide/vue'
import Beyond from './Beyond.vue'
import ImprobaMark from './brand/ImprobaMark.vue'
import StriveMark from './brand/StriveMark.vue'
import Built from './Built.vue'
import Developers from './dev/Developers.vue'
import DemoBoundary from './shell/DemoBoundary.vue'
import { go } from './shell/go'
import { t } from './shell/i18n'
import { locale, setLocale, setTheme, theme } from './shell/prefs'
import { paused, still } from './stage/beats'
import { vParallax, vRise } from './stage/motion'
import Stage from './stage/Stage.vue'
import Day from './Day.vue'
import Themes from './themes/Themes.vue'
import { palette } from './themes/palette'
import { chosen, custom, seed, setMode, style } from './themes/state'
import { FONTS } from './themes/themes'
import HeroScene from './scenes/HeroScene.vue'
import Inputs from './scenes/Inputs.vue'

const LOCALES = ['fr', 'en'] as const
const fr = computed(() => locale.value === 'fr')

// A theme chosen in the studio is laid over the whole page, its light or dark included. Nothing of it is stored: only the
// round button keeps the visitor's preference.
const pageMode = computed(() => (chosen.value ? custom.mode : theme.value))
function toggleMode() {
  const value = pageMode.value === 'dark' ? 'light' : 'dark'
  setTheme(value)
  setMode(value)
}
// After `shell/prefs.ts`, whose watcher sets the same classes from the preference alone.
watch(pageMode, (mode) => {
  document.body.classList.toggle('body--light', mode === 'light')
  document.body.classList.toggle('body--dark', mode === 'dark')
}, { immediate: true })

/** The evening and night moments of the day are dark in both modes: they take the theme's dark side (themes.scss). */
function night(): Record<string, string> {
  const c = palette(seed.value, 'dark')
  return {
    '--night-background': c.background!,
    '--night-foreground': c.foreground!,
    '--night-card': c.card!,
    '--night-muted': c.muted!,
    '--night-primary': c.primary!,
    '--night-primary-foreground': c['primary-foreground']!,
    '--night-line': c.border!,
    '--night-dim': c['muted-foreground']!,
  }
}
const laid = new Set<string>()
watch([chosen, style], () => {
  const { classList, style: body } = document.body
  classList.toggle('d-themed', chosen.value)
  if (!chosen.value) {
    for (const name of laid) body.removeProperty(name)
    laid.clear()
    return
  }
  // Colours glide from the first choice on, the way back included.
  classList.add('d-glide')
  const font = FONTS[custom.font]
  for (const [name, value] of Object.entries({ ...style.value, ...night(), '--s-sans': font, '--s-title': font })) {
    if (!name.startsWith('--')) continue
    body.setProperty(name, value)
    laid.add(name)
  }
})

// An `href` turns a credit into a link.
const credits: { name: string; mark: Component; href?: string }[] = [
  { name: 'Improba', mark: ImprobaMark, href: 'https://improba.fr/' },
  { name: 'Strive', mark: StriveMark, href: 'https://strive-airsoft.com/' },
]

// Loaded apart: the page shows before the real components are there.
const windows = () => import('./demos/Windows.vue').then((m) => m.default as Component)
const handoff = () => import('./demos/Handoff.vue').then((m) => m.default as Component)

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
