<!-- The proofs, before the code: whole projects that run on the library. Their cards are those of the Community page. -->
<template>
  <section id="built" class="d-built" tabindex="-1">
    <h2>{{ fr ? 'Déjà au travail.' : 'Already at work.' }}</h2>
    <p>{{ fr
      ? 'Des projets entiers tournent dessus\u00a0: un atelier d’électronique en 3D, le plan en direct d’un terrain de jeu, le mur d’une maison.'
      : 'Whole projects run on it: a 3D electronics lab, the live plan of a game field, the wall of a home.' }}</p>
    <ul class="d-built__list" data-rise-group>
      <li v-for="p in shown" :key="p.id">
        <a :href="`./community/#projects`" :aria-label="`${p.name}\u00a0: ${text(p.tagline)}`">
          <img :src="`./community/projects/${p.images![0]!.file}`" :alt="text(p.images![0]!.alt)" width="1920" height="1200" loading="lazy" />
          <span><b>{{ p.name }}</b>{{ text(p.tagline) }}</span>
        </a>
      </li>
    </ul>
    <div class="d-actions">
      <a class="d-cta d-cta--quiet" href="./community/">{{ fr ? 'Voir tous les projets' : 'See every project' }}</a>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { projects } from 'virtual:community'
import type { LocalizedText } from '../../skill/card/card.mjs'
import { localText } from './community/projects'
import { locale } from './shell/prefs'

const fr = computed(() => locale.value === 'fr')
const text = (value: LocalizedText) => localText(value, locale.value)

/** The first four that run on the library today and have a picture, in the order of the Community page. */
const shown = projects.filter((p) => p.status === 'using' && p.images?.length).slice(0, 4)
</script>
