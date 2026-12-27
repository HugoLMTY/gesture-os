<template>
  <div class="s-sandbox">
    <header class="s-sandbox__head">
      <h1>{{ t.sandboxTitle }}</h1>
      <p class="s-lead">{{ t.sandboxLead }}</p>
    </header>
    <div class="s-sandbox__columns">
      <SandboxChoices v-model:picked="picked" v-model:link="link" :resolved="resolved" />
      <SandboxProject :files="project.files" :address="address" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import site from '../../../package.json'
import type { Link, Selection } from '../sandbox/contract'
import { t } from '../i18n'
import { api } from '../registry'
import { route } from '../route'
import { bricks } from '../sandbox/bricks'
import { compose, formatSelection, parseSelection, resolveBricks } from '../sandbox/compose'
import SandboxChoices from '../sandbox/SandboxChoices.vue'
import SandboxProject from '../sandbox/SandboxProject.vue'
import { setVariant, variant } from '../variant'

const versions = { gestureOs: api.version || site.dependencies['gesture-os'], mastok: site.dependencies.mastok }
const offered = new Set(bricks.filter((b) => !b.hidden).map((b) => b.id))

/** The bricks the reader ticked; what they need is added by the composer. */
const picked = ref<string[]>([])
const link = ref<Link>('tabs')

/** An address without a selection ticks the preset bricks and leaves the reader's flavour. */
function read(text: string) {
  if (!text) {
    picked.value = bricks.filter((b) => b.preset && !b.hidden).map((b) => b.id)
    link.value = 'tabs'
    return
  }
  const wanted = parseSelection(text)
  picked.value = wanted.bricks.filter((id) => offered.has(id))
  link.value = wanted.link
  setVariant(wanted.flavour)
}
if (route.value.view === 'sandbox') read(route.value.selection)
watch(route, (at) => at.view === 'sandbox' && read(at.selection))

const selection = computed<Selection>(() => ({ bricks: picked.value, flavour: variant.value, link: link.value }))
const resolved = computed(() => resolveBricks(selection.value, bricks))
const project = computed(() => compose(selection.value, bricks, versions))
const address = computed(() => `#/sandbox/${formatSelection(selection.value)}`)

// No history entry per tick.
watch(address, (value) => history.replaceState(history.state, '', value))
</script>
