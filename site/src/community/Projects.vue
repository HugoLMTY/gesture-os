<!-- Whole projects built on the library: one card each, from `projects/`, read when the site is built. -->
<template>
  <section id="projects" class="d-try c-built">
    <h2>{{ fr ? 'Réalisés avec GestureOS' : 'Built with GestureOS' }}</h2>
    <p>{{ fr ? 'Voici des projets construits avec la bibliothèque, et ce dont elle s’occupe dans chacun.' : 'Here are some projects built with the library, and what it takes care of in each of them.' }}</p>

    <ul class="c-projects">
      <li v-for="p in projects" :key="p.id" class="c-card c-project" :style="p.accent ? { '--card-accent': p.accent } : undefined">
        <ProjectShots v-if="p.images" :name="p.name" :images="p.images" @open="(i, from) => viewer?.open(p.name, p.images!, i, from)" />
        <div class="c-project__body">
          <p class="c-project__group">{{ [p.group, p.by && `${fr ? 'par' : 'by'} ${p.by}`].filter(Boolean).join(' · ') }}</p>
          <h3 class="c-project__name">
            {{ p.name }}
            <span v-if="p.status === 'planned'" class="c-tag">{{ fr ? 'Intégration prévue' : 'Integration planned' }}</span>
          </h3>
          <p class="c-project__tagline">{{ text(p.tagline) }}</p>
          <p class="c-project__text">{{ text(p.description) }}</p>

          <ul class="c-chips" :aria-label="p.status === 'planned' ? (fr ? 'Modules prévus' : 'Planned modules') : (fr ? 'Modules utilisés' : 'Modules used')">
            <li v-for="m in p.uses" :key="m">
              <a v-if="moduleDoc(m)" class="c-chip" :href="moduleDoc(m)!" target="_blank" rel="noopener"><span>{{ moduleLabel(m, locale) }}</span></a>
              <span v-else class="c-chip"><span>{{ moduleLabel(m, locale) }}</span></span>
            </li>
          </ul>

          <div v-if="p.inputs?.length || p.with?.length" class="c-project__meta">
            <ul v-if="p.inputs?.length" class="c-project__inputs" :aria-label="fr ? 'Entrées' : 'Inputs'">
              <li v-for="i in p.inputs" :key="i" :title="INPUT_LABELS[i][locale]">
                <component :is="ICONS[i]" :size="18" aria-hidden="true" /><span class="s-sr">{{ INPUT_LABELS[i][locale] }}</span>
              </li>
            </ul>
            <p v-if="p.with?.length">{{ fr ? 'avec' : 'with' }} {{ p.with.map((w) => NAMES[w]).join(' · ') }}</p>
          </div>

          <p v-if="p.url || p.repository" class="c-project__links">
            <a v-if="p.url" class="c-link" :href="p.url" target="_blank" rel="noopener" :aria-label="`${fr ? 'Voir le site de' : 'Visit'} ${p.name}`">
              {{ fr ? 'Voir le site' : 'Visit' }}<ArrowUpRight :size="16" aria-hidden="true" />
            </a>
            <a v-if="p.repository" class="c-link" :href="p.repository" target="_blank" rel="noopener" :aria-label="`${fr ? 'Source de' : 'Source of'} ${p.name}`">
              Source<ArrowUpRight :size="16" aria-hidden="true" />
            </a>
          </p>
        </div>
      </li>
    </ul>

    <ShotViewer ref="viewer" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, type Component } from 'vue'
import { ArrowUpRight, Gamepad2, Hand, Keyboard, MousePointer2, PenTool, Pointer, Smartphone } from '@lucide/vue'
import { projects } from 'virtual:community'
import type { CardCompanion, CardInput, LocalizedText } from '../../../skill/card/card.mjs'
import { locale } from '../shell/prefs'
import { INPUT_LABELS, localText, moduleDoc, moduleLabel } from './projects'
import ProjectShots from './ProjectShots.vue'
import ShotViewer from './ShotViewer.vue'

const fr = computed(() => locale.value === 'fr')
const text = (value: LocalizedText) => localText(value, locale.value)
const viewer = ref<InstanceType<typeof ShotViewer>>()

const ICONS: Record<CardInput, Component> = {
  mouse: MousePointer2,
  touch: Pointer,
  pen: PenTool,
  keyboard: Keyboard,
  hands: Hand,
  phone: Smartphone,
  gamepad: Gamepad2,
}
const NAMES: Record<CardCompanion, string> = { mastok: 'mastok', 'anubis-ui': 'AnubisUI' }
</script>
