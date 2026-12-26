<template>
  <article class="s-demo">
    <header v-if="heading || note || guide" class="s-demo__head">
      <component :is="`h${level}`" v-if="heading" tabindex="-1" :lang="headingLang">
        <Inline :text="heading" />
        <template v-if="detail">&#32;<code class="s-demo__detail">{{ detail }}</code></template>
      </component>
      <p v-if="note" :lang="headingLang"><Inline :text="note" /></p>
      <a v-if="guide" class="s-doc s-demo__guide" :href="guide" target="_blank" rel="noopener">
        {{ t.inGuide }}<span class="s-sr">: {{ label }}</span>
        <ExternalLink :size="14" aria-hidden="true" />
      </a>
    </header>
    <fieldset v-if="shown.mastok" class="s-variant">
      <legend class="s-sr">{{ t.codeShown }}</legend>
      <label v-for="v in VARIANTS" :key="v">
        <input type="radio" :name="name" :value="v" :checked="variant === v" @change="setVariant(v)" />
        <span>{{ v === 'mastok' ? 'GestureOS × Mastok' : 'GestureOS' }}</span>
      </label>
    </fieldset>
    <DemoFrame v-if="demo" :file="demo.file" :variant="demo.variant" :title="label || demo.file">
      <template v-if="foldable" #tools>
        <button type="button" class="s-btn s-btn--quiet s-live__code" :aria-expanded="open" :aria-controls="codeId" @click="open = !open">
          <CodeXml :size="16" aria-hidden="true" />
          {{ t.code }}
        </button>
      </template>
    </DemoFrame>
    <!-- With a demo to look at, the code of a long walk waits to be asked for, and is only drawn then. -->
    <div :id="codeId" class="s-demo__code">
      <CodeBlock v-if="!demo || !foldable || open" :code="code" :link="link" />
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { CodeXml, ExternalLink } from '@lucide/vue'
import { demos } from 'virtual:gos-demos'
import type { Example } from '../contract'
import { exampleCode } from '../examples'
import type { Linker } from '../highlight'
import { t, tr } from '../i18n'
import { VARIANTS, setVariant, variant } from '../variant'
import CodeBlock from './CodeBlock.vue'
import DemoFrame from './DemoFrame.vue'
import Inline from './Inline.vue'

/** An example: its live demo when it has one, and its code. The walk through a guide gives the rest. */
const props = withDefaults(
  defineProps<{
    example: Example
    link?: Linker
    /** The guide's heading, when the example has no title of its own, with what tells two under one heading apart. */
    title?: string
    detail?: string
    note?: string
    /** The language of `title` and `note` when it is not the page's. */
    headingLang?: string
    level?: 3 | 4
    /** The heading of the guide on GitHub. */
    guide?: string
    /** The code starts folded when there is a demo. */
    foldable?: boolean
  }>(),
  { level: 3 },
)

// One radio group per card, all bound to the same page-wide choice.
const name = useId()
const codeId = useId()
const open = ref(false)
const heading = computed(() => props.title ?? (props.example.title ? tr(props.example.title) : ''))
const note = computed(() => props.note ?? (props.example.note ? tr(props.example.note) : ''))
const label = computed(() => [heading.value.replaceAll('`', ''), props.detail].filter(Boolean).join(' '))
const shown = computed(() => exampleCode(props.example))
const code = computed(() => (variant.value === 'mastok' && shown.value.mastok) || shown.value.code)
// The example runs when it has a harness (src/docs/demos/); the same switch picks which of the two.
const demo = computed(() => {
  const file = props.example.file
  const found = file === undefined ? undefined : demos[file]
  if (file === undefined || !found) return null
  if (variant.value === 'mastok' && found.mastokHeight !== undefined) return { file, variant: 'mastok' as const }
  // A demo that only runs with Mastok leaves the code alone otherwise.
  return found.height === undefined ? null : { file, variant: 'gos' as const }
})
</script>
