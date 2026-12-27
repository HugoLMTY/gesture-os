<template>
  <div class="s-sandbox-choices">
    <fieldset class="s-sandbox-set">
      <legend>{{ t.sandboxWith }}</legend>
      <div class="s-variant">
        <label v-for="v in VARIANTS" :key="v">
          <input type="radio" name="sandbox-flavour" :value="v" :checked="variant === v" @change="setVariant(v)" />
          <span>{{ v === 'mastok' ? 'GestureOS × Mastok' : 'GestureOS' }}</span>
        </label>
      </div>
    </fieldset>

    <fieldset class="s-sandbox-set">
      <legend>{{ t.sandboxBricks }}</legend>
      <template v-for="family in families" :key="family.id">
        <h3 class="s-label">{{ tr(family.title) }}</h3>
        <ul class="s-sandbox-bricks">
          <li v-for="brick in family.bricks" :key="brick.id" class="s-sandbox-brick">
            <input
              :id="`sandbox-${brick.id}`"
              type="checkbox"
              :checked="resolved.ids.includes(brick.id)"
              :disabled="resolved.held.has(brick.id)"
              :aria-labelledby="`sandbox-${brick.id}-title`"
              :aria-describedby="`sandbox-${brick.id}-summary sandbox-${brick.id}-needed`"
              @change="toggle(brick.id)"
            />
            <label :for="`sandbox-${brick.id}`">
              <strong :id="`sandbox-${brick.id}-title`">{{ tr(brick.title) }}</strong>
              <span :id="`sandbox-${brick.id}-summary`">{{ tr(brick.summary) }}</span>
            </label>
            <!-- Always there, so that nothing moves when a row gets held. -->
            <p class="s-sandbox-brick__more">
              <a v-if="brick.module" class="s-ref" :href="`#/${brick.module}`">
                {{ t.sandboxReference }}<span class="s-sr">: {{ tr(brick.title) }}</span>
              </a>
              <span :id="`sandbox-${brick.id}-needed`">{{ neededBy(brick.id) }}</span>
            </p>
          </li>
        </ul>
      </template>
    </fieldset>

    <fieldset class="s-sandbox-set s-sandbox-link" :disabled="!linked" aria-describedby="sandbox-nolink">
      <legend>{{ t.sandboxLink }}</legend>
      <label v-for="option in links" :key="option.value">
        <input type="radio" name="sandbox-link" :value="option.value" :checked="link === option.value" @change="link = option.value" />
        <span>{{ option.label }}</span>
      </label>
      <!-- Keeps its room: nothing appears or disappears. -->
      <p id="sandbox-nolink" :class="{ 'is-unused': linked }">{{ t.sandboxNoLink }}</p>
    </fieldset>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { t, tr } from '../i18n'
import { VARIANTS, setVariant, variant } from '../variant'
import { bricks } from './bricks'
import type { resolveBricks } from './compose'
import { FAMILIES, type Link } from './contract'

const props = defineProps<{ resolved: ReturnType<typeof resolveBricks> }>()
const picked = defineModel<string[]>('picked', { required: true })
const link = defineModel<Link>('link', { required: true })

const families = FAMILIES.map((f) => ({ ...f, bricks: bricks.filter((b) => b.family === f.id && !b.hidden) })).filter((f) => f.bricks.length)
const linked = computed(() => props.resolved.ids.includes('link'))
const links = computed<{ value: Link; label: string }[]>(() => [
  { value: 'tabs', label: t.value.sandboxTabs },
  { value: 'relay', label: t.value.sandboxRelay },
])

function toggle(id: string) {
  picked.value = picked.value.includes(id) ? picked.value.filter((other) => other !== id) : [...picked.value, id]
}

function neededBy(id: string) {
  const by = props.resolved.held.get(id)
  const names = by?.flatMap((other) => bricks.filter((b) => b.id === other).map((b) => tr(b.title)))
  return names?.length ? t.value.sandboxNeededBy(names.join(', ')) : ''
}
</script>
