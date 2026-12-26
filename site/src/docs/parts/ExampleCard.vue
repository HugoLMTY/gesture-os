<template>
  <article class="s-demo">
    <header v-if="example.title || example.note" class="s-demo__head">
      <h3 v-if="example.title">{{ tr(example.title) }}</h3>
      <p v-if="example.note"><Inline :text="tr(example.note)" /></p>
    </header>
    <CodeBlock :code="example.code.trimEnd()" :link="link" />
  </article>
</template>

<script setup lang="ts">
import type { Example } from '../contract'
import type { Linker } from '../highlight'
import { tr } from '../i18n'
import CodeBlock from './CodeBlock.vue'
import Inline from './Inline.vue'

defineProps<{ example: Example; link?: Linker }>()
</script>
