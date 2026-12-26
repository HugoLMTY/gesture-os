<!-- AnubisUI: one small application, two dozen themes, and a few settings to make another. -->
<template>
  <section id="themes" ref="root" class="d-themes" tabindex="-1" @click.capture="holdControl" @input.capture="holdControl">
    <h2>{{ fr ? 'Et à vos couleurs.' : 'And in your colours.' }}</h2>
    <p>{{ fr
      ? 'Un musée, une école et une salle de sport n’ont pas le même visage. Avec AnubisUI, les couleurs se choisissent à un seul endroit, et toute l’interface suit, en clair comme en sombre.'
      : 'A museum, a school and a gym do not look alike. With AnubisUI, colours are chosen in one place and the whole interface follows, in light and in dark.' }}</p>

    <div class="k-studio">
      <div class="k-frame" :style="style"><ThemeApp :theme="preset" :font="FONTS[custom.font]" /></div>

      <div class="k-panel" role="group" :aria-label="fr ? 'Régler le thème' : 'Adjust the theme'">
        <p class="k-panel__name"><component :is="preset.icon" :size="20" aria-hidden="true" />{{ tr(preset.who) }}</p>

        <div class="k-modes" role="group" :aria-label="fr ? 'Clair ou sombre' : 'Light or dark'">
          <button type="button" :aria-pressed="custom.mode === 'light'" @click="setMode('light')"><Sun :size="16" aria-hidden="true" />{{ fr ? 'Clair' : 'Light' }}</button>
          <button type="button" :aria-pressed="custom.mode === 'dark'" @click="setMode('dark')"><Moon :size="16" aria-hidden="true" />{{ fr ? 'Sombre' : 'Dark' }}</button>
        </div>

        <div class="k-field">
          <span id="k-colour">{{ fr ? 'Couleur' : 'Colour' }}</span>
          <div class="k-swatches" role="group" aria-labelledby="k-colour">
            <button v-for="c in COLOURS" :key="c.hex" type="button" :style="{ background: c.hex }" :aria-label="tr(c.name)"
              :aria-pressed="custom.primary === c.hex" @click="adjust({ primary: c.hex })" />
            <label class="k-any" :style="{ '--any': custom.primary }">
              <span class="s-sr">{{ fr ? 'Une autre couleur' : 'Another colour' }}</span>
              <input type="color" :value="custom.primary" @input="adjust({ primary: ($event.target as HTMLInputElement).value })" />
              <Pipette :size="16" aria-hidden="true" />
            </label>
          </div>
        </div>

        <label class="k-field">
          <span>{{ fr ? 'Arrondis' : 'Corners' }}</span>
          <input type="range" min="0" max="30" :value="custom.radius" @input="adjust({ radius: +($event.target as HTMLInputElement).value })" />
        </label>

        <label class="k-check">
          <input type="checkbox" :checked="custom.squircle" @change="adjust({ squircle: ($event.target as HTMLInputElement).checked })" />
          <span>{{ fr ? 'Coins continus (squircle)' : 'Continuous corners (squircle)' }}</span>
          <small v-if="!squircleDrawn">{{ fr ? 'Ce navigateur les garde ronds' : 'This browser keeps them round' }}</small>
        </label>

        <div class="k-field">
          <span id="k-font">{{ fr ? 'Police' : 'Font' }}</span>
          <div class="k-fonts" role="group" aria-labelledby="k-font">
            <button v-for="(family, name) in FONTS" :key="name" type="button" :style="{ fontFamily: family }" :aria-label="fontName(family)"
              :aria-pressed="custom.font === name" @click="adjust({ font: name })">Aa</button>
          </div>
        </div>


        <button type="button" class="k-copy" @click="copy">
          <Check v-if="copied" :size="16" aria-hidden="true" /><Copy v-else :size="16" aria-hidden="true" />
          {{ copied ? (fr ? 'Couleurs copiées' : 'Colours copied') : (fr ? 'Copier pour AnubisUI' : 'Copy for AnubisUI') }}
        </button>
        <span class="s-sr" role="status">{{ copied ? (fr ? 'Couleurs copiées' : 'Colours copied') : '' }}</span>
      </div>
    </div>

    <div class="k-head">
      <h3>{{ fr ? `${THEMES.length} idées pour commencer` : `${THEMES.length} ideas to start from` }}</h3>
      <div class="k-arrows">
        <button ref="back" type="button" :disabled="atStart" :aria-label="fr ? 'Thèmes précédents' : 'Previous themes'" @click="page(-1)">
          <ChevronLeft :size="22" aria-hidden="true" />
        </button>
        <button ref="forth" type="button" :disabled="atEnd" :aria-label="fr ? 'Thèmes suivants' : 'Next themes'" @click="page(1)">
          <ChevronRight :size="22" aria-hidden="true" />
        </button>
      </div>
    </div>
    <div ref="row" class="k-wall" :class="{ 'k-wall--before': !atStart, 'k-wall--after': !atEnd }" role="group"
      :aria-label="fr ? 'Choisir un thème' : 'Choose a theme'" @scroll.passive="edges" @wheel.passive="onWheel" @focusin="take"
      @pointerdown="onPress" @touchstart.passive="onTouchStart" @touchmove.passive="onTouchMove">
      <button v-for="(theme, i) in THEMES" :key="theme.id" type="button" class="k-tile" :style="tiles[i]" :aria-pressed="preset.id === theme.id" @click="choose(theme)">
        <span class="k-tile__top"><component :is="theme.icon" :size="20" aria-hidden="true" /><i /><i /><i /></span>
        <b>{{ tr(theme.who) }}</b>
        <span class="k-tile__foot" aria-hidden="true"><i /><i /></span>
      </button>
    </div>
    <p class="k-note" :class="{ on: chosen }">{{ fr ? 'Toute la page prend le thème choisi.' : 'The whole page takes the theme you choose.' }}</p>
    <button type="button" class="d-cta d-cta--quiet k-reset" :disabled="!chosen" @click="reset">{{ fr ? 'Rendre ses couleurs à la page' : 'Give the page its colours back' }}</button>
    <div class="k-more">
      <a class="d-cta d-cta--out" href="https://hugolmty.github.io/anubis-ui/" target="_blank" rel="noopener">
        {{ fr ? 'Découvrir AnubisUI' : 'Discover AnubisUI' }}<ArrowUpRight :size="18" aria-hidden="true" />
      </a>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, Copy, Moon, Pipette, Sun } from '@lucide/vue'
import { holdControl } from '../shell/hold'
import { tr } from '../shell/i18n'
import { locale, theme as pageTheme } from '../shell/prefs'
import { still, stopped } from '../stage/beats'
import ThemeApp from './ThemeApp.vue'
import { anubisConfig } from './palette'
import { adjust, choose, chosen, custom, modeOf, next, preset, reset, seed, setMode, squircleDrawn, style, themeStyle } from './state'
import { FONTS, THEMES } from './themes'

const fr = computed(() => locale.value === 'fr')
const root = ref<HTMLElement>()
const tiles = computed(() => THEMES.map((t) => themeStyle(t.seed, modeOf(t), t.radius, t.font)))
const fontName = (family: string) => family.split("'")[1]!.replace(' Variable', '')

const COLOURS = [
  { hex: '#e5383b', name: { fr: 'Rouge', en: 'Red' } },
  { hex: '#ff8a1f', name: { fr: 'Orange', en: 'Orange' } },
  { hex: '#2f9e5b', name: { fr: 'Vert', en: 'Green' } },
  { hex: '#12a5b5', name: { fr: 'Turquoise', en: 'Turquoise' } },
  { hex: '#0e7c86', name: { fr: 'Canard', en: 'Teal' } },
  { hex: '#2f5de0', name: { fr: 'Bleu', en: 'Blue' } },
  { hex: '#7b3ff2', name: { fr: 'Violet', en: 'Purple' } },
  { hex: '#e6399b', name: { fr: 'Rose', en: 'Pink' } },
  { hex: '#22262b', name: { fr: 'Encre', en: 'Ink' } },
]

// The row of themes. It follows the tour, until someone moves it themselves.
const row = ref<HTMLElement>()
const back = ref<HTMLButtonElement>()
const forth = ref<HTMLButtonElement>()
const atStart = ref(true)
const atEnd = ref(false)
let taken = false
const take = () => (taken = true)
const behavior = () => (still.value ? 'instant' : 'smooth')

function edges() {
  const el = row.value!
  atStart.value = el.scrollLeft <= 1
  atEnd.value = el.scrollLeft >= el.scrollWidth - el.clientWidth - 1
}
// A button that reaches its end is disabled: the focus it holds goes to the other one, not to nowhere.
watch([atStart, atEnd], () => {
  if (atStart.value && document.activeElement === back.value) forth.value!.focus({ preventScroll: true })
  if (atEnd.value && document.activeElement === forth.value) back.value!.focus({ preventScroll: true })
}, { flush: 'post' })

/** About one view, to the left or to the right. */
function page(way: 1 | -1) {
  take()
  const el = row.value!
  const { paddingLeft, paddingRight } = getComputedStyle(el)
  el.scrollBy({ left: way * (el.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight)), behavior: behavior() })
}
// Only what scrolls the row sideways counts: a wheel or a finger going down the page passes through.
const onWheel = (e: WheelEvent) => {
  if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) take()
}
const onPress = (e: PointerEvent) => {
  if (e.button === 1) take() // The middle button scrolls by dragging.
}
let touch = { x: 0, y: 0 }
const onTouchStart = (e: TouchEvent) => (touch = { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY })
const onTouchMove = (e: TouchEvent) => {
  const dx = Math.abs(e.touches[0]!.clientX - touch.x)
  if (dx > 8 && dx > Math.abs(e.touches[0]!.clientY - touch.y)) take()
}
// The row only: `scrollIntoView` would move the page too.
watch(preset, () => {
  if (taken || chosen.value) return
  const el = row.value!
  const tile = el.children[THEMES.indexOf(preset.value)] as HTMLElement
  el.scrollTo({ left: tile.offsetLeft - (el.clientWidth - tile.offsetWidth) / 2, behavior: behavior() })
})
let resized: ResizeObserver | undefined

// The page's own light or dark switch takes the themes with it.
watch(pageTheme, setMode)

// The tour: one theme after the other while the section is on screen, until someone chooses.
const visible = ref(false)
let timer = 0
watch([visible, stopped, chosen, preset], () => {
  clearTimeout(timer)
  if (visible.value && !stopped.value && !chosen.value) timer = window.setTimeout(next, 2200)
})

let seen: IntersectionObserver | undefined
let near: IntersectionObserver | undefined
onMounted(() => {
  const frame = root.value!.querySelector('.k-frame')!
  seen = new IntersectionObserver(([entry]) => (visible.value = entry!.isIntersecting), { threshold: 0.35 })
  seen.observe(frame)
  near = new IntersectionObserver(([entry]) => {
    if (!entry!.isIntersecting) return
    near!.disconnect()
    void import('./fonts')
  }, { rootMargin: '1200px' })
  near.observe(root.value!)
  resized = new ResizeObserver(edges)
  resized.observe(row.value!)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  clearTimeout(done)
  seen?.disconnect()
  near?.disconnect()
  resized?.disconnect()
})

const copied = ref(false)
let done = 0
async function copy() {
  try {
    await navigator.clipboard.writeText(anubisConfig(seed.value, custom.squircle))
  } catch {
    return // The browser refused: the button keeps its first label.
  }
  copied.value = true
  clearTimeout(done)
  done = window.setTimeout(() => (copied.value = false), 2400)
}
</script>
