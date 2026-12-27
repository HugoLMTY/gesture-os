<template>
  <article class="s-page">
    <p class="s-label">{{ t.module }}</p>
    <h1 class="s-path">{{ module.path }}</h1>
    <p v-if="tr(module.title) !== module.path" class="s-subtitle">{{ tr(module.title) }}</p>
    <p v-if="tr(module.summary)" class="s-lead"><Inline :text="tr(module.summary)" /></p>

    <ImportLine v-if="line" :code="line" />
    <p v-if="module.needs" class="s-needs"><strong>{{ t.needs }}</strong> <Inline :text="tr(module.needs)" /></p>

    <p v-if="starters.length" class="s-sandbox-start">
      <a v-for="brick in starters" :key="brick.id" class="s-doc" :href="startHref(brick.id)">
        {{ t.sandboxStart }}<span v-if="starters.length > 1">: {{ tr(brick.title) }}</span>
        <ArrowRight :size="15" aria-hidden="true" />
      </a>
    </p>

    <ExampleWalk v-if="module.example || module.examples || module.guide" :module="module" :link="link" />

    <section v-for="section in sections" :key="section.id" class="s-group">
      <div class="s-group__head">
        <h2>{{ section.title }}</h2>
        <a v-if="section.guide" class="s-doc" :href="guideUrl(section.guide)" target="_blank" rel="noopener">
          {{ t.guide }}<span class="s-sr">: {{ section.title }}</span>
          <ExternalLink :size="14" aria-hidden="true" />
        </a>
      </div>
      <ApiTable v-if="section.rows.length" :level="3" :rows="section.rows" :columns="columns" :module="module" clip>
        <template #title><span class="s-sr">{{ section.title }}</span></template>
      </ApiTable>
      <Chips v-if="section.types.length" :items="section.types" />
    </section>

    <p v-for="from in module.passes" :key="from" class="s-passes">
      {{ t.passes }} <template v-if="locale === 'fr'">ce que donne </template>
      <a v-if="moduleByPath.get(from)" class="s-ref" :href="moduleHref(moduleByPath.get(from)!)"><code class="s-name">{{ from }}</code></a>
      <code v-else class="s-name">{{ from }}</code>
    </p>

    <p v-if="module.guide">
      <a class="s-doc" :href="guideUrl(module.guide)" target="_blank" rel="noopener">
        {{ t.guideOnGithub }}
        <ExternalLink :size="15" aria-hidden="true" />
      </a>
    </p>

    <Pager :previous="step(-1)" :next="step(1)" />
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ArrowRight, ExternalLink } from '@lucide/vue'
import { locale } from '../../shell/prefs'
import type { ApiSymbol } from '../contract'
import { kindName, t, tr } from '../i18n'
import ApiTable, { type Key, type Row } from '../parts/ApiTable.vue'
import Chips from '../parts/Chips.vue'
import ExampleWalk from '../parts/ExampleWalk.vue'
import ImportLine from '../parts/ImportLine.vue'
import Inline from '../parts/Inline.vue'
import Pager from '../parts/Pager.vue'
import { describe, guideUrl, hrefOf, moduleByPath, moduleHref, moduleImport, modules, resolve, type Module, type Ref } from '../registry'
import { bricks } from '../sandbox/bricks'
import { formatSelection } from '../sandbox/compose'
import { oneLine } from '../text'
import { variant } from '../variant'

const props = defineProps<{ module: Module }>()

const line = computed(() => moduleImport(props.module))
const starters = computed(() => bricks.filter((b) => !b.hidden && b.module === props.module.id))
const startHref = (id: string) => `#/sandbox/${formatSelection({ bricks: [id], flavour: variant.value, link: 'tabs' })}`
const link = (name: string) => {
  const ref = resolve(name, props.module)
  return ref && hrefOf(ref.module, ref.symbol)
}

const columns = computed<{ key: Key; label: string }[]>(() => [
  { key: 'name', label: t.value.name },
  { key: 'type', label: t.value.signature },
  { key: 'doc', label: t.value.description },
])

// The signature without what the name column already says.
function short(s: ApiSymbol) {
  const text = oneLine(s.signature.split(/\n(?=(?:export )?(?:declare )?(?:async )?function )/)[0]!)
  const head = new RegExp(`^(?:export )?(?:declare )?(?:async )?(?:function|const|let|class) ${s.name.replaceAll('$', '\\$')}\\b\\s*`)
  return text.replace(head, '').replace(/^: /, '')
}

const row = ({ module, symbol }: Ref): Row => ({
  name: symbol.name,
  href: hrefOf(module, symbol),
  tag: kindName(symbol.kind),
  type: short(symbol),
  doc: describe(module, symbol, locale.value),
})

const sections = computed(() => {
  const module = props.module
  const left = new Set(module.own)
  // An entry that only passes symbols on (`gesture-os/server`) lists them in its groups, each linked to its own page.
  const borrowed = (name: string) => {
    const from = module.own.length ? undefined : moduleByPath.get(module.passed.get(name) ?? '')
    const symbol = from?.byName.get(name)
    return symbol ? { module: from!, symbol } : undefined
  }
  const take = (names: string[]): Ref[] =>
    names.flatMap((name) => {
      const symbol = module.byName.get(name)
      if (symbol) return left.delete(symbol) ? [{ module, symbol }] : []
      return borrowed(name) ?? []
    })
  const out = module.groups.map((group, i) => ({
    id: String(i),
    title: tr(group.title),
    guide: group.guide,
    rows: take(group.names).map(row),
    types: take(group.types ?? []),
  }))
  const rest = [...left].map((symbol) => ({ module, symbol }))
  out.push({
    id: 'other',
    title: t.value.other,
    guide: undefined,
    rows: rest.filter(({ symbol }) => symbol.kind !== 'type' && symbol.kind !== 'interface').map(row),
    types: rest.filter(({ symbol }) => symbol.kind === 'type' || symbol.kind === 'interface'),
  })
  return out.filter((s) => s.rows.length || s.types.length)
})

function step(by: number) {
  const other = modules[modules.indexOf(props.module) + by]
  return other && { name: other.path, href: moduleHref(other) }
}
</script>
