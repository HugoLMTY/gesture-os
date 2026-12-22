<template>
  <section class="s-api" :aria-labelledby="`${uid}-title`">
    <component :is="`h${level ?? 2}`" :id="`${uid}-title`">
      <slot name="title">{{ title }}</slot>
      <span class="s-count">{{ rows.length }}</span>
    </component>
    <table class="s-table" :aria-labelledby="`${uid}-title`">
      <thead>
        <tr>
          <th v-for="column in shown" :key="column.key" scope="col" :class="`s-col-${column.key}`">{{ column.label }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, i) in rows" :key="`${row.name}-${i}`">
          <th scope="row">
            <a v-if="row.href" class="s-ref s-name" :href="row.href">{{ row.name }}</a>
            <code v-else class="s-name">{{ row.name }}</code>
            <span v-if="row.tag" class="s-tag">{{ row.tag }}</span>
            <span v-if="row.from" class="s-mark-from">
              {{ t.inherited }} <TypeCode :code="row.from" :module="module" :self="self" />
            </span>
          </th>
          <td
            v-for="column in shown.slice(1)"
            :key="column.key"
            :data-label="column.label"
            :class="{ 's-empty': !row[column.key] }"
          >
            <div v-if="column.key === 'doc' && row.doc"><DocText :text="row.doc" /></div>
            <!-- A default stated in words ("the config's `gap` (8)") is prose, not a type. -->
            <span v-else-if="column.key === 'default' && row.default?.includes(' `')"><Inline :text="row.default" /></span>
            <TypeCode
              v-else-if="row[column.key]"
              :class="{ 's-clip': clip }"
              :code="row[column.key]!"
              :module="module"
              :self="self"
              :title="clip ? row[column.key] : undefined"
            />
            <span v-else aria-hidden="true">–</span>
          </td>
        </tr>
      </tbody>
    </table>
    <slot />
  </section>
</template>

<script lang="ts">
export type Key = 'name' | 'type' | 'default' | 'doc'

export interface Row {
  name: string
  href?: string
  /** A small mark under the name: "optional", or the kind of an export. */
  tag?: string
  /** The interface an inherited member comes from. */
  from?: string
  type?: string
  default?: string
  doc?: string
}
</script>

<script setup lang="ts">
import { computed, useId } from 'vue'
import { t } from '../i18n'
import type { Module } from '../registry'
import DocText from './DocText.vue'
import Inline from './Inline.vue'
import TypeCode from './TypeCode.vue'

const props = defineProps<{
  title?: string
  level?: number
  rows: Row[]
  columns: { key: Key; label: string }[]
  module: Module
  self?: string
  /** Types kept on one line: the whole is on the export's own page. */
  clip?: boolean
}>()
const uid = useId()

// A column nothing fills is left out.
const shown = computed(() => props.columns.filter((c) => c.key === 'name' || props.rows.some((r) => r[c.key])))
</script>
