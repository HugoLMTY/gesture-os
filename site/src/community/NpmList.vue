<!-- The packages that carry the keyword, as they were when the site was built. Their texts are only ever shown as text. -->
<template>
  <section id="npm" class="d-try c-npm">
    <h2>{{ fr ? 'Sur npm' : 'On npm' }}</h2>
    <p class="c-warning">
      <ShieldAlert :size="20" aria-hidden="true" />
      <span>{{ fr
        ? 'Les paquets sont listés automatiquement d’après leur mot-clé et ne sont pas relus. Un paquet est du code qui s’exécute dans votre page : lisez-le avant de l’installer.'
        : 'Packages are listed automatically by keyword and are not reviewed. A package is code that runs in your page: read it before you install it.' }}</span>
    </p>

    <ul v-if="entries.length" class="c-cards">
      <li v-for="e in entries" :key="e.name" class="c-card">
        <p class="c-card__tags">
          <span class="c-tag">{{ fr ? 'Application' : 'Application' }}</span>
          <span v-if="e.featured" class="c-tag c-tag--picked">{{ fr ? 'Sélection' : 'Picked' }}</span>
        </p>
        <h3><a class="c-link" :href="e.npm" target="_blank" rel="noopener nofollow">{{ e.name }}</a></h3>
        <p v-if="e.description" class="c-card__text">{{ e.description }}</p>
        <p class="c-card__meta">
          <span v-if="e.version">v{{ e.version }}</span>
          <time v-if="e.date" :datetime="e.date">{{ day(e.date) }}</time>
          <span v-if="e.by">{{ fr ? 'par' : 'by' }} {{ e.by }}</span>
        </p>
        <a v-if="e.repository" class="c-link c-card__repo" :href="e.repository" target="_blank" rel="noopener nofollow"
          :aria-label="`${fr ? 'Dépôt de' : 'Repository of'} ${e.name}`">
          {{ fr ? 'Dépôt' : 'Repository' }}<ArrowUpRight :size="16" aria-hidden="true" />
        </a>
      </li>
    </ul>

    <div v-else class="c-empty">
      <Package :size="32" aria-hidden="true" />
      <h3>{{ fr ? 'La première place est libre.' : 'The first place is free.' }}</h3>
      <p>{{ fr ? 'Aucun paquet ne porte encore le mot-clé' : 'No package carries the keyword yet:' }} <code>{{ KEYWORD }}</code>.</p>
      <a class="d-cta d-cta--quiet" href="#make">{{ fr ? 'Publier la vôtre' : 'Publish yours' }}</a>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ArrowUpRight, Package, ShieldAlert } from '@lucide/vue'
import entries from 'virtual:community'
import { locale } from '../shell/prefs'
import { KEYWORD } from './config'

const fr = computed(() => locale.value === 'fr')
const format = computed(() => new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }))
const day = (date: string) => format.value.format(new Date(date))
</script>
