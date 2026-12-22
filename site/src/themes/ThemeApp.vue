<!-- A small invented application, drawn with the theme only: every colour, corner and letter comes from it. -->
<template>
  <div class="k-app" aria-hidden="true">
    <header class="k-bar">
      <span class="k-logo"><component :is="theme.icon" /></span>
      <b>{{ tr(theme.who) }}</b>
      <i class="k-tab k-tab--on" /><i class="k-tab" /><i class="k-tab" />
      <span class="k-dot" />
    </header>

    <div class="k-body">
      <Transition name="k-swap" mode="out-in">
        <section :key="theme.id" class="k-main">
          <h3>{{ tr(theme.title) }}</h3>

          <div v-if="theme.view === 'gallery'" class="k-gallery">
            <i v-for="n in 6" :key="n" :class="`k-art k-art--${n}`" />
          </div>
          <div v-else-if="theme.view === 'chart'" class="k-chart">
            <i v-for="(h, i) in BARS" :key="i" :style="{ height: `${h}%` }" :class="{ on: i === 5 }" />
          </div>
          <ol v-else class="k-agenda">
            <li v-for="([what, value], i) in theme.rows" :key="i" :class="{ on: i === 1 }"><i /><span>{{ tr(what) }}</span><b>{{ word(value) }}</b></li>
          </ol>

          <div class="k-foot"><span class="k-button">{{ tr(theme.action) }}</span><span class="k-button k-button--quiet"><i /></span></div>
        </section>
      </Transition>

      <aside class="k-win">
        <div class="k-win__bar"><i /><i /><i /></div>
        <p v-for="([what, value], i) in theme.rows" :key="i"><span>{{ tr(what) }}</span><b>{{ word(value) }}</b></p>
        <div class="k-meter"><i /></div>
        <div class="k-switches"><i class="on" /><i /><i class="on" /></div>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import { tr, type Text } from '../shell/i18n'
import type { ThemePreset } from './themes'

defineProps<{ theme: ThemePreset }>()

const BARS = [38, 52, 44, 66, 58, 92, 74, 61]
const word = (value: string | Text) => (typeof value === 'string' ? value : tr(value))
</script>
