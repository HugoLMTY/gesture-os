<template>
  <section class="s-sandbox-project" aria-labelledby="sandbox-project">
    <div class="s-sandbox-project__head">
      <h2 id="sandbox-project">{{ t.sandboxProject }}</h2>
      <p class="s-count" role="status">{{ t.sandboxFiles(files.length) }}</p>
    </div>
    <ImportLine code="npm install && npm run dev" />
    <div class="s-sandbox-actions">
      <button type="button" class="s-btn" @click="download">
        <Download :size="16" aria-hidden="true" />
        {{ t.sandboxZip }}
      </button>
      <CopyButton :text="link" :label="t.sandboxCopyLink" />
    </div>

    <div ref="box" class="s-sandbox-files">
      <TransitionGroup tag="ul" name="s-sandbox-file" class="s-sandbox-list" :aria-label="t.sandboxFileList">
        <li v-for="file in files" :key="file.path">
          <button type="button" :aria-pressed="file.path === current?.path" @click="selected = file.path">
            <span>{{ file.path }}</span>
            <small v-if="file.from">{{ brickTitle(file.from) }}</small>
          </button>
        </li>
      </TransitionGroup>
      <div class="s-sandbox-code">
        <!-- Markdown is prose: coloured as code, its words would turn into keywords. -->
        <CodeBlock v-if="current" :key="current.path" :code="current.code" :plain="current.lang === 'md'" />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import { Download } from '@lucide/vue'
import { t, tr } from '../i18n'
import CodeBlock from '../parts/CodeBlock.vue'
import CopyButton from '../parts/CopyButton.vue'
import ImportLine from '../parts/ImportLine.vue'
import { bricks } from './bricks'
import type { ProjectFile } from './contract'
import { zip } from './zip'

const props = defineProps<{ files: ProjectFile[]; address: string }>()

const MAIN = 'src/main.ts'
const selected = ref(MAIN)
const current = computed(() => props.files.find((f) => f.path === selected.value) ?? props.files.find((f) => f.path === MAIN))
watch(
  () => props.files,
  (files) => {
    if (!files.some((f) => f.path === selected.value)) selected.value = MAIN
  },
)

// Keeps the selected file in the list's own scroll (a row on a narrow screen): `scrollIntoView` would move the page.
const box = useTemplateRef<HTMLElement>('box')
function reveal() {
  const item = box.value?.querySelector<HTMLElement>('[aria-pressed="true"]')
  const list = item?.closest('ul')
  if (!item || !list) return
  const a = item.getBoundingClientRect()
  const b = list.getBoundingClientRect()
  list.scrollBy(Math.min(0, a.left - b.left) || Math.max(0, a.right - b.right), Math.min(0, a.top - b.top) || Math.max(0, a.bottom - b.bottom))
}
onMounted(reveal)
watch([current, () => props.files.length], reveal, { flush: 'post' })

const link = computed(() => `${location.href.split('#')[0]}${props.address}`)
const brickTitle = (id: string) => {
  const brick = bricks.find((b) => b.id === id)
  return brick ? tr(brick.title) : id
}

function download() {
  const bytes = zip(props.files.map((f) => ({ path: `gesture-os-sandbox/${f.path}`, code: f.code })))
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: 'gesture-os-sandbox.zip' })
  document.body.append(a)
  a.click()
  a.remove()
  // Not at once: some browsers read the address after the click.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
</script>
