<!-- The screens of one card: a strip that scrolls sideways, one image per view. A press opens the image large. -->
<template>
  <div class="c-shots">
    <ul
      ref="strip"
      class="c-shots__strip"
      :tabindex="many ? 0 : undefined"
      :aria-label="`${fr ? 'Écrans de' : 'Screens of'} ${name}`"
      @scroll.passive="follow"
      @pointerdown="aim = null"
      @wheel.passive="aim = null"
      @keydown="aim = null"
    >
      <li v-for="(image, i) in images" :key="image.file">
        <button type="button" class="c-shots__open" aria-haspopup="dialog" :tabindex="i === at ? undefined : -1" @click="open(i, $event)">
          <img :src="`projects/${image.file}`" :alt="text(image.alt)" width="1920" height="1200" loading="lazy" />
        </button>
      </li>
    </ul>

    <!-- `aria-disabled`, not `disabled`: the button keeps the focus when the end is reached. -->
    <template v-if="many">
      <button type="button" class="c-round c-shots__prev" :aria-label="fr ? 'Écran précédent' : 'Previous screen'" :aria-disabled="at === 0" @click="go(at - 1)">
        <ChevronLeft :size="20" aria-hidden="true" />
      </button>
      <button type="button" class="c-round c-shots__next" :aria-label="fr ? 'Écran suivant' : 'Next screen'" :aria-disabled="at === images.length - 1" @click="go(at + 1)">
        <ChevronRight :size="20" aria-hidden="true" />
      </button>
      <p class="c-shots__count">{{ at + 1 }} / {{ images.length }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import type { CardImage } from '../../../skill/card/card.mjs'
import { locale } from '../shell/prefs'
import { localText } from './projects'

const props = defineProps<{ name: string; images: CardImage[] }>()
const emit = defineEmits<{ open: [index: number, opener: HTMLElement] }>()

const fr = computed(() => locale.value === 'fr')
const many = computed(() => props.images.length > 1)
const text = (value: CardImage['alt']) => localText(value, locale.value)

const strip = ref<HTMLElement>()
const at = ref(0)
// Where a button is scrolling to: the positions passed on the way do not count, so two quick presses advance twice.
let aim: number | null = null

function follow() {
  const el = strip.value!
  const seen = Math.round(el.scrollLeft / el.clientWidth)
  if (aim !== null && seen !== aim) return
  aim = null
  at.value = seen
}

function go(index: number) {
  if (index < 0 || index >= props.images.length) return
  at.value = aim = index
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  strip.value!.scrollTo({ left: index * strip.value!.clientWidth, behavior: still ? 'auto' : 'smooth' })
}

// A press does not give a button the focus everywhere: it is handed over to be given back on close.
const open = (index: number, event: Event) => emit('open', index, event.currentTarget as HTMLElement)
</script>
