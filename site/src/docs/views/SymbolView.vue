<template>
  <article class="s-page">
    <p class="s-label">{{ module.path }} · {{ kindName(symbol.kind) }}</p>
    <h1 :class="{ 's-const': symbol.kind === 'const' }">{{ symbol.name }}</h1>

    <template v-if="notes?.summary">
      <p class="s-lead"><Inline :text="tr(notes.summary)" /></p>
      <DocText :text="symbol.doc" />
    </template>
    <template v-else>
      <p v-if="lead" class="s-lead"><Inline :text="lead" /></p>
      <DocText :text="symbol.doc" :skip="lead ? 1 : 0" />
    </template>

    <p v-if="symbol.deprecated !== undefined" class="s-deprecated" role="note">
      <TriangleAlert :size="18" aria-hidden="true" />
      <span><strong>{{ t.deprecated }}.</strong> <Inline :text="symbol.deprecated" /></span>
    </p>

    <ImportLine :code="symbolImport(module, symbol)" />

    <div class="s-signature">
      <CodeBlock :code="symbol.signature" :link="link" />
    </div>

    <section v-if="notes?.examples?.length" class="s-demos" :aria-label="t.examples">
      <ExampleCard v-for="(example, i) in notes.examples" :key="i" :example="example" :link="link" />
    </section>

    <ApiTable v-if="params.length" :title="t.parameters" :rows="params" :columns="columns(t.type)" :module="module" :self="symbol.name" />

    <ApiTable
      v-for="option in options"
      :key="option.type"
      :rows="option.rows"
      :columns="columns(t.type)"
      :module="module"
      :self="symbol.name"
    >
      <template #title>{{ t.options }} · <TypeCode :code="option.type" :module="module" :self="symbol.name" /></template>
    </ApiTable>

    <section v-if="symbol.returns && symbol.returns !== 'void'" class="s-returns">
      <h2>{{ t.returns }}</h2>
      <div v-if="symbol.returns.includes('\n')" class="s-signature">
        <CodeBlock :code="symbol.returns" :link="link" />
      </div>
      <p v-else><TypeCode :code="symbol.returns" :module="module" :self="symbol.name" /></p>
      <template v-if="returned">
        <ApiTable
          v-for="table in returned"
          :key="table.id"
          :level="3"
          :title="table.title"
          :rows="table.rows"
          :columns="table.columns"
          :module="module"
          :self="symbol.name"
        />
      </template>
    </section>

    <ApiTable
      v-for="table in own"
      :key="table.id"
      :title="table.title"
      :rows="table.rows"
      :columns="table.columns"
      :module="module"
      :self="symbol.name"
    />

    <section v-if="symbol.value">
      <h2>{{ t.value }}</h2>
      <div class="s-signature">
        <CodeBlock :code="spread(symbol.value)" :link="link" />
      </div>
    </section>

    <p v-if="t.englishNote" class="s-english">{{ t.englishNote }}</p>

    <section v-if="users.length">
      <h2>{{ t.usedBy }}</h2>
      <Chips :items="users" />
    </section>

    <section v-if="related.length">
      <h2>{{ t.related }}</h2>
      <Chips :items="related" />
    </section>

    <p class="s-links">
      <a v-if="guide" class="s-doc" :href="guideUrl(guide)" target="_blank" rel="noopener">
        {{ t.guideOnGithub }}
        <ExternalLink :size="15" aria-hidden="true" />
      </a>
      <a class="s-doc" :href="sourceUrl(symbol)" target="_blank" rel="noopener">
        {{ t.source }}
        <ExternalLink :size="15" aria-hidden="true" />
      </a>
    </p>

    <Pager :previous="step(-1)" :next="step(1)" />
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ExternalLink, TriangleAlert } from '@lucide/vue'
import type { ApiMember, ApiSymbol } from '../contract'
import { kindName, t, tr } from '../i18n'
import ApiTable, { type Key, type Row } from '../parts/ApiTable.vue'
import Chips from '../parts/Chips.vue'
import CodeBlock from '../parts/CodeBlock.vue'
import DocText from '../parts/DocText.vue'
import ExampleCard from '../parts/ExampleCard.vue'
import ImportLine from '../parts/ImportLine.vue'
import Inline from '../parts/Inline.vue'
import Pager from '../parts/Pager.vue'
import TypeCode from '../parts/TypeCode.vue'
import { guideOf, guideUrl, hrefOf, resolve, sourceUrl, symbolImport, usedBy, type Module } from '../registry'
import { blocks, oneLine, spread } from '../text'

const props = defineProps<{ module: Module; symbol: ApiSymbol }>()

const notes = computed(() => props.module.notes[props.symbol.name])
const lead = computed(() => {
  const first = blocks(props.symbol.doc)[0]
  return first?.kind === 'text' ? first.lines.join(' ') : ''
})

const link = (name: string) => {
  const ref = name === props.symbol.name ? undefined : resolve(name, props.module)
  return ref && hrefOf(ref.module, ref.symbol)
}

const columns = (type: string): { key: Key; label: string }[] => [
  { key: 'name', label: t.value.name },
  { key: 'type', label: type },
  { key: 'default', label: t.value.default },
  { key: 'doc', label: t.value.description },
]

const memberRow = (m: ApiMember): Row => ({
  name: m.name,
  tag: m.optional ? t.value.optional : undefined,
  from: m.from,
  type: oneLine(m.type),
  // A method has no default.
  default: m.method ? undefined : m.default,
  doc: m.doc,
})

/** Methods, properties and events of an interface, an object type or a class. */
function tablesOf(s: ApiSymbol, propertiesFirst: boolean) {
  const l = t.value
  const members = s.members ?? []
  const methods = {
    id: 'methods',
    title: l.methods,
    rows: members.filter((m) => m.method).map(memberRow),
    columns: columns(l.signatureOnly).filter((c) => c.key !== 'default'),
  }
  // A constant's members are the keys of its object.
  const keys = s.kind === 'const'
  const properties = {
    id: 'properties',
    title: keys ? l.keys : l.properties,
    rows: members.filter((m) => !m.method).map(memberRow),
    columns: columns(keys ? l.value : l.type),
  }
  const events = {
    id: 'events',
    title: l.events,
    rows: (s.events ?? []).map((e): Row => ({ name: e.name, type: oneLine(e.type), doc: e.doc })),
    columns: columns(l.payload),
  }
  return [...(propertiesFirst ? [properties, methods] : [methods, properties]), events].filter((table) => table.rows.length)
}

/** The interface of the library a type written in a signature stands for, wrappers aside. */
function interfaceOf(type: string) {
  let name = oneLine(type).replace(/\s*\|\s*(undefined|null)\b/g, '')
  name = name.replace(/^(?:Partial|Readonly|Promise)<(.*)>$/, '$1').replace(/<.*>$/, '')
  const ref = resolve(name, props.module)
  return ref?.symbol.members?.length ? ref.symbol : undefined
}

const params = computed<Row[]>(() =>
  (props.symbol.params ?? []).map((p) => ({
    name: p.name,
    tag: p.optional ? t.value.optional : undefined,
    type: oneLine(p.type),
    default: p.default,
    doc: p.doc,
  })),
)

// One table per interface, even when two parameters share it.
const options = computed(() => {
  const found = new Set((props.symbol.params ?? []).flatMap((p) => interfaceOf(p.type) ?? []))
  return [...found].map((type) => ({ type: type.name, rows: type.members!.map(memberRow) }))
})

const returned = computed(() => {
  const found = props.symbol.returns ? interfaceOf(props.symbol.returns) : undefined
  return found && tablesOf(found, false)
})

const own = computed(() => (props.symbol.kind === 'function' ? [] : tablesOf(props.symbol, true)))

const users = computed(() =>
  props.symbol.kind === 'interface' || props.symbol.kind === 'type' ? usedBy(props.symbol, props.module) : [],
)
const related = computed(() =>
  (notes.value?.related ?? []).flatMap((name) => {
    const ref = name === props.symbol.name ? undefined : resolve(name, props.module)
    return ref ?? []
  }),
)
const guide = computed(() => guideOf(props.module, props.symbol))

function step(by: number) {
  const other = props.module.ordered[props.module.ordered.indexOf(props.symbol) + by]
  return other && { name: other.name, href: hrefOf(props.module, other) }
}
</script>
