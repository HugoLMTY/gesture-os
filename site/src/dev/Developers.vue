<template>
  <section id="dev" class="d-dev">
    <h2>{{ fr ? 'Pour les développeurs\u00a0: un appui, un seul preneur.' : 'For developers: one press, one owner.' }}</h2>
    <p>{{ fr
      ? 'GestureOS est la bibliothèque d’interaction du web\u00a0: tap, appui long et glisser, un seul preneur par geste, depuis n’importe quelle entrée. Du TypeScript sans dépendance, environ 5\u00a0ko compressé pour le cœur.'
      : 'GestureOS is the web interaction library: tap, hold and drag with one owner per gesture, from any input. Plain TypeScript, zero dependencies, about 5 kB gzipped for the core.' }}</p>
    <div class="d-dev__install">
      <code>{{ INSTALL }}</code>
      <button type="button" class="s-btn s-btn--icon d-dev__copy" :aria-label="fr ? 'Copier la commande' : 'Copy the command'" @click="copy">
        <Check v-if="copied" :size="18" aria-hidden="true" /><Copy v-else :size="18" aria-hidden="true" />
      </button>
      <span class="s-sr" aria-live="polite">{{ copied ? (fr ? 'Copié' : 'Copied') : '' }}</span>
    </div>
    <pre class="d-dev__code" tabindex="0" :aria-label="fr ? 'Exemple de code' : 'Code sample'"><code><template v-for="(l, i) in code" :key="i">{{ l[0] }}<span v-if="l[1]" class="d-dev__note">{{ l[1] }}</span>{{ '\n' }}</template></code></pre>
    <p class="d-dev__yours">{{ fr
      ? 'pick, select, grab, moveTo, undoMove et commitMove sont les fonctions de votre application.'
      : 'pick, select, grab, moveTo, undoMove and commitMove are your app’s own functions.' }}</p>
    <ul class="d-dev__links">
      <li v-for="l in links" :key="l.href"><a :href="l.href" target="_blank" rel="noopener">{{ l.label }}<ArrowUpRight :size="16" aria-hidden="true" /></a></li>
    </ul>
    <h3>{{ fr ? 'Plus que le geste' : 'More than gestures' }}</h3>
    <p class="d-dev__more">{{ fr
      ? 'Cinq familles, chacune utilisable seule\u00a0: importez-en une, les autres restent hors de votre bundle.'
      : 'Five families, each usable alone: import one and the others stay out of your bundle.' }}</p>
    <ul class="d-dev__families">
      <li v-for="f in families" :key="f.href">
        <a :href="f.href" target="_blank" rel="noopener"><b>{{ f.name }}</b><span>{{ f.text }}</span><ArrowUpRight :size="16" aria-hidden="true" /></a>
      </li>
    </ul>
    <p class="d-dev__vue">
      {{ fr ? 'Avec Vue\u00a0?' : 'Using Vue?' }}
      <a href="https://mastok.gesture-os.com/" target="_blank" rel="noopener">mastok</a>
      {{ fr ? 'fournit les composants\u00a0:' : 'gives you the components:' }}
      <code>npm install mastok@next gesture-os@next</code>
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { ArrowUpRight, Check, Copy } from '@lucide/vue'
import { locale } from '../shell/prefs'

const INSTALL = 'npm install gesture-os'
const DOCS = 'https://github.com/HugoLMTY/gesture-os/blob/main/docs'
const STARTER = 'https://stackblitz.com/github/HugoLMTY/gesture-os/tree/main/examples/starter'
const fr = computed(() => locale.value === 'fr')

// Each line is its code, then its comment.
const code = computed<[string, string?][]>(() => [
  ["import { createGestures, attach } from 'gesture-os'"],
  [''],
  ["const stage = document.querySelector<HTMLElement>('#stage')!"],
  ["stage.style.touchAction = 'none' ", fr.value ? '// le doigt glisse sans défiler' : '// fingers drag, no scrolling'],
  ['const gestures = createGestures()'],
  ['attach(stage, gestures)'],
  [''],
  ['', fr.value ? '// Deux fonctions veulent le même appui. On les interroge par priorité,' : '// Two features want the same press. Handlers are asked by priority,'],
  ['', fr.value ? '// et la première qui renvoie true prend le geste.' : '// and the first that returns true owns the gesture.'],
  ["gestures.on('tap', (e) => {"],
  ['  const part = pick(e.x, e.y)'],
  ['  if (!part) return ', fr.value ? '// pas à nous : on demande au suivant' : '// not ours: the next handler is asked'],
  ['  select(part)'],
  ['  return true ', fr.value ? '// à nous : personne d’autre ne voit ce tap' : '// ours: nobody else sees this tap'],
  ["}, { id: 'part.select' })"],
  [''],
  ["gestures.on('holdDrag', (e) => {"],
  ["  if (e.phase === 'start') return grab(e.x0, e.y0) ", fr.value ? '// true : le glisser est à nous' : '// true: the drag is ours'],
  ["  if (e.phase === 'move') moveTo(e.x, e.y)"],
  ["  if (e.phase === 'end') e.cancelled ? undoMove() : commitMove()"],
  ["}, { id: 'part.move', priority: 10 })"],
])

const links = computed(() => [
  { href: `${DOCS}/getting-started.md`, label: fr.value ? 'Premiers pas' : 'Getting started' },
  { href: STARTER, label: fr.value ? 'Essayer dans le navigateur' : 'Try it in the browser' },
  { href: `${DOCS}/README.md`, label: 'Documentation' },
  // The reference is a page of this site.
  { href: './docs/', label: fr.value ? 'Référence de l’API' : 'API reference' },
  { href: `${DOCS}/compare.md`, label: fr.value ? 'Comparée aux autres' : 'Compared to' },
  { href: `${DOCS}/status.md`, label: fr.value ? 'État et limites' : 'Status and limits' },
])

// The five families of the README, each with its first guide.
const families = computed(() =>
  fr.value
    ? [
        { name: 'Entrées', text: 'Les gestes d’un appui, les pointeurs virtuels, les poses de la main, la navigation de caméra.', href: `${DOCS}/gestures.md` },
        { name: 'Commandes', text: 'Une action nommée une fois\u00a0; ce qui la déclenche est une donnée que l’utilisateur peut changer.', href: `${DOCS}/commands.md` },
        { name: 'Surfaces', text: 'Des fenêtres flottantes, des grilles de tuiles, des menus écrits en JSON, des pages.', href: `${DOCS}/panels.md` },
        { name: 'Accueil', text: 'Des applications avec un cycle de vie, et un écran d’accueil en tuiles.', href: `${DOCS}/apps.md` },
        { name: 'Écrans', text: 'Une vue envoyée à l’écran voisin, plusieurs personnes sur une même vue, et le lien entre eux.', href: `${DOCS}/handoff.md` },
      ]
    : [
        { name: 'Input', text: 'Press gestures, virtual pointers, hand poses, camera navigation.', href: `${DOCS}/gestures.md` },
        { name: 'Commands', text: 'An action named once; what triggers it is data a user can rebind.', href: `${DOCS}/commands.md` },
        { name: 'Surfaces', text: 'Floating windows, tile grids, menus written in JSON, pages.', href: `${DOCS}/panels.md` },
        { name: 'Home', text: 'Applications with a lifecycle, and a home screen of tiles.', href: `${DOCS}/apps.md` },
        { name: 'Screens', text: 'A view sent to the next screen, several people on one view, and the link between them.', href: `${DOCS}/handoff.md` },
      ],
)

const copied = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
async function copy() {
  try {
    await navigator.clipboard.writeText(INSTALL)
  } catch {
    return // no clipboard here: the command can still be selected by hand
  }
  copied.value = true
  clearTimeout(timer)
  timer = setTimeout(() => (copied.value = false), 2000)
}
onBeforeUnmount(() => clearTimeout(timer))
</script>
