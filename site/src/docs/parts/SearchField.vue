<template>
  <div class="s-search" role="search">
    <Search :size="16" aria-hidden="true" />
    <input
      ref="input"
      v-model="query"
      type="search"
      :placeholder="t.search"
      :aria-label="t.search"
      autocomplete="off"
      spellcheck="false"
      @keydown.enter.prevent="openBest"
      @keydown.esc="clear"
    />
    <kbd v-if="!query" aria-hidden="true">/</kbd>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { Search } from '@lucide/vue'
import { t } from '../i18n'
import { hrefOf } from '../registry'
import { bestMatch, query } from '../search'

const emit = defineEmits<{ opened: [] }>()
const input = ref<HTMLInputElement>()

function openBest() {
  const best = bestMatch.value
  if (!best) return
  location.hash = hrefOf(best.module, best.symbol)
  input.value?.blur()
  emit('opened')
}

// With text, Escape empties the field; empty, it goes on to the drawer, which closes.
function clear(event: KeyboardEvent) {
  if (!query.value) return
  event.preventDefault()
  query.value = ''
}

defineExpose({ focus: () => input.value?.focus() })
</script>
