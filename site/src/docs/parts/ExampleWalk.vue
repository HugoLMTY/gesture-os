<template>
  <section class="s-walk" aria-labelledby="examples">
    <h2 id="examples">{{ t.examples }}</h2>
    <p v-if="t.guidesInEnglish && groups.length" class="s-walk__english">{{ t.guidesInEnglish }}</p>

    <nav v-if="count > 1" class="s-walk__index" :aria-label="t.exampleList">
      <template v-for="group in groups" :key="group.guide">
        <p v-if="groups.length > 1" class="s-label" lang="en">{{ group.title }}</p>
        <ul>
          <li v-for="item in group.items" :key="item.id">
            <a :href="item.href" @click="again($event, item.href, item.card)">
              <span lang="en"><Inline :text="item.heading" /></span>
              <code v-if="item.detail" class="s-demo__detail">{{ item.detail }}</code>
              <template v-if="item.live">
                <Play :size="12" aria-hidden="true" />
                <span class="s-sr">({{ t.runsHere }})</span>
              </template>
            </a>
          </li>
        </ul>
      </template>
    </nav>

    <div class="s-demos">
      <ExampleCard v-for="(example, i) in first" :key="i" :example="example" :link="link" foldable />
      <template v-for="group in groups" :key="group.guide">
        <h3 v-if="groups.length > 1" class="s-walk__guide" lang="en">{{ group.title }}</h3>
        <ExampleCard
          v-for="item in group.items"
          :id="item.card"
          :key="item.id"
          class="s-walk__card"
          :example="{ file: item.id }"
          :title="item.heading"
          :detail="item.detail"
          :note="item.note"
          heading-lang="en"
          :level="groups.length > 1 ? 4 : 3"
          :guide="`${guideUrl(group.guide)}#${item.anchor}`"
          :link="link"
          foldable
        />
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { Play } from '@lucide/vue'
import { demos } from 'virtual:gos-demos'
import { guides } from 'virtual:gos-walks'
import type { Example } from '../contract'
import type { Linker } from '../highlight'
import { t } from '../i18n'
import { guideUrl, type Module } from '../registry'
import { route } from '../route'
import { cardId, walkOf } from '../walk'
import ExampleCard from './ExampleCard.vue'
import Inline from './Inline.vue'

/** A module's examples: those of its guide, in the guide's order, with their list on top. */
const props = defineProps<{ module: Module; link?: Linker }>()

const groups = computed(() => {
  const { module } = props
  const wanted = module.examples ?? (module.guide ? [module.guide] : [])
  return walkOf(wanted, guides).map((group) => ({
    ...group,
    items: group.examples.map((e) => ({
      ...e,
      // Two examples under one heading are told apart by their names.
      detail: group.examples.some((o) => o !== e && o.anchor === e.anchor) ? e.id.split('/')[1] : undefined,
      card: `ex-${cardId(e.id)}`,
      href: `#/${module.id}/~${cardId(e.id)}`,
      live: !!demos[e.id],
    })),
  }))
})

// The module's own examples that no guide walks through: written in the module's file.
const first = computed<Example[]>(() => {
  const walked = new Set(groups.value.flatMap((g) => g.items.map((i) => i.id)))
  const own = [props.module.example, ...(props.module.more ?? [])]
  return own.filter((e): e is Example => !!e && !(e.file !== undefined && walked.has(e.file)))
})
const count = computed(() => groups.value.reduce((n, g) => n + g.items.length, 0))

function go(card: string) {
  const target = document.getElementById(card)
  if (!target) return
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  target.scrollIntoView({ behavior: still ? 'instant' : 'smooth', block: 'start' })
  target.querySelector<HTMLElement>('h3, h4')?.focus({ preventScroll: true })
}

// The link of the card already in the address changes no route.
function again(event: MouseEvent, href: string, card: string) {
  if (location.hash !== href || event.metaKey || event.ctrlKey || event.shiftKey) return
  event.preventDefault()
  go(card)
}

const wantedCard = computed(() => {
  const at = route.value
  return at.view === 'module' && at.module === props.module && at.example ? `ex-${at.example}` : undefined
})
watch(wantedCard, (card) => card && go(card), { flush: 'post' })
// Opened by its address: once the page is laid out.
onMounted(() => wantedCard.value && requestAnimationFrame(() => go(wantedCard.value!)))
</script>
