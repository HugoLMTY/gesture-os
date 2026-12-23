<template>
  <nav v-if="previous || next" class="s-pager" data-trail-jump :aria-label="`${t.previous} / ${t.next}`">
    <a v-if="previous" class="s-pager__prev" :href="previous.href" rel="prev">
      <span>← {{ t.previous }}</span>
      <strong>{{ previous.name }}</strong>
    </a>
    <a v-if="next" class="s-pager__next" :href="next.href" rel="next">
      <span>{{ t.next }} →</span>
      <strong>{{ next.name }}</strong>
    </a>
  </nav>
</template>

<script setup lang="ts">
import { t } from '../i18n'

defineProps<{ previous?: { name: string; href: string }; next?: { name: string; href: string } }>()
</script>
