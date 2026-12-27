<template>
  <div class="s-page">
    <header class="s-hero g-dots g-fade">
      <p class="s-label">gesture-os<template v-if="api.version"> · v{{ api.version }}</template></p>
      <h1>{{ t.title }}</h1>
      <p class="s-lead">{{ t.lead }}</p>
      <ImportLine code="npm install gesture-os" />
    </header>

    <a class="s-sandbox-entry" href="#/sandbox">
      <FlaskConical :size="22" aria-hidden="true" />
      <span>
        <strong>{{ t.sandbox }}</strong>
        <span>{{ t.sandboxCard }}</span>
      </span>
      <ArrowRight :size="18" aria-hidden="true" />
    </a>

    <section>
      <h2>{{ t.conventions }}</h2>
      <ul class="s-conventions">
        <li v-for="line in t.conventionLines" :key="line"><Inline :text="line" /></li>
      </ul>
    </section>

    <section>
      <h2>{{ t.modules }} <span class="s-count">{{ modules.length }}</span></h2>
      <ul class="s-cards">
        <li v-for="module in modules" :key="module.id" class="s-card">
          <p class="s-label">{{ module.path }}</p>
          <h3>
            <a :href="moduleHref(module)">{{ tr(module.title) }}</a>
            <span class="s-count">{{ module.own.length || module.passed.size }}</span>
          </h3>
          <p v-if="tr(module.summary)" class="s-card__text"><Inline :text="tr(module.summary)" /></p>
          <ul class="s-card__names">
            <li v-for="symbol in module.featured.slice(0, 4)" :key="symbol.name">
              <a class="s-ref" :href="hrefOf(module, symbol)">{{ symbol.name }}</a>
            </li>
          </ul>
        </li>
      </ul>
    </section>

    <section>
      <h2>{{ t.guides }}</h2>
      <a class="s-doc" :href="guideUrl('README.md')" target="_blank" rel="noopener">
        {{ t.guidesLink }}
        <ExternalLink :size="15" aria-hidden="true" />
      </a>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ArrowRight, ExternalLink, FlaskConical } from '@lucide/vue'
import { t, tr } from '../i18n'
import ImportLine from '../parts/ImportLine.vue'
import Inline from '../parts/Inline.vue'
import { api, guideUrl, hrefOf, moduleHref, modules } from '../registry'
</script>
