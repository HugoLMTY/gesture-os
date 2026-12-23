<template>
  <nav class="s-trail" :aria-label="t.trail">
    <ol>
      <li>
        <a href="#/"><House :size="14" aria-hidden="true" />{{ t.trailHome }}</a>
      </li>
      <li v-for="(crumb, i) in crumbs" :key="crumb.path">
        <ChevronRight :size="14" aria-hidden="true" />
        <span v-if="i === crumbs.length - 1" aria-current="page">{{ crumb.label }}</span>
        <a v-else :href="`#/${crumb.path}`">{{ crumb.label }}</a>
      </li>
    </ol>
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ChevronRight, House } from '@lucide/vue'
import { t } from '../i18n'
import { parse } from '../route'
import { trail } from '../trail'

// Named as the page's own `h1`.
const crumbs = computed(() =>
  trail.value.trail.flatMap((path) => {
    const at = parse(`#/${path}`)
    if (at.view !== 'module' && at.view !== 'symbol') return []
    return { path, label: at.view === 'symbol' ? at.symbol.name : at.module.path }
  }),
)
</script>
