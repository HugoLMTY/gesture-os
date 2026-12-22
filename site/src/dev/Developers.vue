<template>
  <section id="dev" class="d-dev">
    <h2>{{ fr ? 'Pour les développeurs\u00a0: un premier geste en dix lignes.' : 'For developers: your first gesture in ten lines.' }}</h2>
    <p>{{ fr
      ? 'GestureOS est une bibliothèque TypeScript sans dépendance. Un appui devient un tap, un appui long ou un appui long suivi d’un glisser, et une seule fonction le prend.'
      : 'GestureOS is a plain TypeScript library with no dependency. A press becomes a tap, a long press or a hold-and-drag, and one handler owns it.' }}</p>
    <div class="d-dev__install">
      <code>{{ INSTALL }}</code>
      <button type="button" class="s-btn s-btn--icon d-dev__copy" :aria-label="fr ? 'Copier la commande' : 'Copy the command'" @click="copy">
        <Check v-if="copied" :size="18" aria-hidden="true" /><Copy v-else :size="18" aria-hidden="true" />
      </button>
      <span class="s-sr" aria-live="polite">{{ copied ? (fr ? 'Copié' : 'Copied') : '' }}</span>
    </div>
    <pre class="d-dev__code" tabindex="0" :aria-label="fr ? 'Exemple de code' : 'Code sample'"><code><template v-for="(l, i) in code" :key="i">{{ l[0] }}<span v-if="l[1]" class="d-dev__note">{{ l[1] }}</span>{{ '\n' }}</template></code></pre>
    <p class="d-dev__yours">{{ fr
      ? 'select, grab, moveTo, undoMove et commitMove sont les fonctions de votre application.'
      : 'select, grab, moveTo, undoMove and commitMove are your app’s own functions.' }}</p>
    <ul class="d-dev__links">
      <li v-for="l in links" :key="l.href"><a :href="l.href" target="_blank" rel="noopener">{{ l.label }}<ArrowUpRight :size="16" aria-hidden="true" /></a></li>
    </ul>
    <p class="d-dev__vue">
      {{ fr ? 'Avec Vue\u00a0?' : 'Using Vue?' }}
      <a href="https://hugolmty.github.io/mastok/" target="_blank" rel="noopener">mastok</a>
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
const fr = computed(() => locale.value === 'fr')

// Each line is its code, then its comment.
const code = computed<[string, string?][]>(() => [
  ["import { createGestures, attach } from 'gesture-os'"],
  [''],
  ["const stage = document.getElementById('stage')!"],
  ["stage.style.touchAction = 'none' ", fr.value ? '// le doigt glisse sans défiler' : '// fingers drag, no scrolling'],
  ['const gestures = createGestures()'],
  ['attach(stage, gestures)'],
  ["gestures.on('tap', (e) => { select(e.x, e.y); return true })"],
  ["gestures.on('holdDrag', (e) => {"],
  ["  if (e.phase === 'start') return grab(e.x0, e.y0)"],
  ["  if (e.phase === 'move') moveTo(e.x, e.y)"],
  ["  if (e.phase === 'end') e.cancelled ? undoMove() : commitMove()"],
  ['})'],
])

const links = computed(() => [
  { href: `${DOCS}/getting-started.md`, label: fr.value ? 'Premiers pas' : 'Getting started' },
  { href: `${DOCS}/README.md`, label: 'Documentation' },
  // The reference is a page of this site.
  { href: './docs/', label: fr.value ? 'Référence de l’API' : 'API reference' },
])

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
