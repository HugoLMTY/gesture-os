<template>
  <div class="s-page">
    <p class="s-label">404</p>
    <h1>{{ t.notFound }}</h1>
    <p class="s-lead">{{ t.notFoundText }}</p>
    <p><a class="s-btn" href="#/">{{ t.backHome }}</a></p>
  </div>
</template>

<script setup lang="ts">
import { t } from '../i18n'
</script>
