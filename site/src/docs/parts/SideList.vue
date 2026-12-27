<template>
  <nav class="s-list" :aria-label="t.modules">
    <a v-if="!query.trim()" class="s-list__sandbox" href="#/sandbox" :aria-current="route.view === 'sandbox' ? 'page' : undefined">
      <FlaskConical :size="16" aria-hidden="true" />
      {{ t.sandbox }}
    </a>
    <p v-if="query.trim() && !groups.length" class="s-list__none" role="status">{{ t.noResult }}</p>
    <section v-for="group in groups" :key="group.module.id">
      <h2 class="s-list__group">
        <a :href="moduleHref(group.module)" :aria-current="group.module === currentModule ? 'page' : undefined">
          <span>{{ group.module.path }}</span>
          <span class="s-count">{{ group.module.own.length || group.module.passed.size }}</span>
        </a>
      </h2>
      <ul>
        <li v-for="symbol in group.symbols" :key="symbol.name">
          <a :href="hrefOf(group.module, symbol)" :aria-current="symbol === current ? 'page' : undefined">{{ symbol.name }}</a>
        </li>
        <li v-if="group.more > 0">
          <a class="s-list__more" :href="moduleHref(group.module)">{{ t.more(group.more) }}</a>
        </li>
      </ul>
    </section>
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { FlaskConical } from '@lucide/vue'
import { t } from '../i18n'
import { hrefOf, moduleHref, modules } from '../registry'
import { route } from '../route'
import { query, results } from '../search'

const current = computed(() => (route.value.view === 'symbol' ? route.value.symbol : undefined))
// The module's own link is highlighted on its page only; on a symbol's page the symbol is.
const currentModule = computed(() => (route.value.view === 'module' ? route.value.module : undefined))

const groups = computed(() => {
  if (query.value.trim()) return results.value
  const at = route.value
  return modules.map((module) => {
    // A symbol that is not featured is listed while its page is open, so the list says where one is.
    const extra = at.view === 'symbol' && at.module === module && !module.featured.includes(at.symbol) ? [at.symbol] : []
    return { module, symbols: [...module.featured, ...extra], more: 0 }
  })
})
</script>
