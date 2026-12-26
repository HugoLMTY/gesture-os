<!-- One screen, large: a single dialog for every card of the section. -->
<template>
  <dialog ref="dialog" class="c-viewer" :aria-label="shown?.name" @click="backdrop" @close="back" @keydown.left.prevent="go(-1)" @keydown.right.prevent="go(1)">
    <!-- The content stays after `close()`, for as long as the dialog fades out. -->
    <div v-if="shown" class="c-viewer__box">
      <div class="c-viewer__head">
        <p class="c-viewer__name">{{ shown.name }}</p>
        <p v-if="many" class="c-viewer__count">{{ at + 1 }} / {{ shown.images.length }}</p>
        <button type="button" class="c-round c-viewer__close" autofocus :aria-label="fr ? 'Fermer' : 'Close'" @click="dialog!.close()">
          <X :size="20" aria-hidden="true" />
        </button>
      </div>
      <figure>
        <img :src="`projects/${image!.file}`" alt="" width="1920" height="1200" />
        <div class="c-viewer__foot">
          <button v-if="many" type="button" class="c-round" :aria-label="fr ? 'Écran précédent' : 'Previous screen'" :aria-disabled="at === 0" @click="go(-1)">
            <ChevronLeft :size="20" aria-hidden="true" />
          </button>
          <figcaption aria-live="polite">{{ localText(image!.alt, locale) }}</figcaption>
          <button v-if="many" type="button" class="c-round" :aria-label="fr ? 'Écran suivant' : 'Next screen'" :aria-disabled="at === shown.images.length - 1" @click="go(1)">
            <ChevronRight :size="20" aria-hidden="true" />
          </button>
        </div>
      </figure>
    </div>
  </dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, shallowRef } from 'vue'
import { ChevronLeft, ChevronRight, X } from '@lucide/vue'
import type { CardImage } from '../../../skill/card/card.mjs'
import { locale } from '../shell/prefs'
import { localText } from './projects'

const fr = computed(() => locale.value === 'fr')
const dialog = ref<HTMLDialogElement>()
const shown = shallowRef<{ name: string; images: CardImage[] }>()
const at = ref(0)
const image = computed(() => shown.value?.images[at.value])
const many = computed(() => (shown.value?.images.length ?? 0) > 1)
let opener: HTMLElement | undefined

async function open(name: string, images: CardImage[], index: number, from: HTMLElement) {
  shown.value = { name, images }
  at.value = index
  opener = from
  await nextTick()
  dialog.value!.showModal()
}

function go(step: number) {
  const next = at.value + step
  if (shown.value && next >= 0 && next < shown.value.images.length) at.value = next
}

// The dialog is no larger than its content: a press whose target is the dialog itself fell on the backdrop.
const backdrop = (event: Event) => event.target === dialog.value && dialog.value!.close()
const back = () => opener?.focus({ preventScroll: true })

defineExpose({ open })
</script>
