<template>
  <article class="s-demo">
    <header v-if="example.title || example.note" class="s-demo__head">
      <h3 v-if="example.title">{{ tr(example.title) }}</h3>
      <p v-if="example.note"><Inline :text="tr(example.note)" /></p>
    </header>
    <fieldset v-if="shown.mastok" class="s-variant">
      <legend class="s-sr">{{ t.codeShown }}</legend>
      <label v-for="v in VARIANTS" :key="v">
        <input type="radio" :name="name" :value="v" :checked="variant === v" @change="setVariant(v)" />
        <span>{{ v === 'mastok' ? 'GestureOS × Mastok' : 'GestureOS' }}</span>
      </label>
    </fieldset>
    <CodeBlock :code="code" :link="link" />
  </article>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'
import type { Example } from '../contract'
import { exampleCode } from '../examples'
import type { Linker } from '../highlight'
import { t, tr } from '../i18n'
import { VARIANTS, setVariant, variant } from '../variant'
import CodeBlock from './CodeBlock.vue'
import Inline from './Inline.vue'

const props = defineProps<{ example: Example; link?: Linker }>()

// One radio group per card, all bound to the same page-wide choice.
const name = useId()
const shown = computed(() => exampleCode(props.example))
const code = computed(() => (variant.value === 'mastok' && shown.value.mastok) || shown.value.code)
</script>
