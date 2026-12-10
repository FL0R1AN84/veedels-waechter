<script setup lang="ts">
import BrandName from './BrandName.vue';

defineProps<{ active: 'datenschutz' | 'impressum' }>();
</script>

<template>
  <header class="legal-header"><a class="legal-brand" href="/"><BrandName /></a></header>
  <main class="legal-content"><slot /></main>
  <footer class="legal-footer" aria-label="Navigation">
    <a href="/">Zur Startseite</a>
    <a href="/datenschutz/" rel="nofollow" :aria-current="active === 'datenschutz' ? 'page' : undefined">Datenschutz</a>
    <a href="/impressum/" rel="nofollow" :aria-current="active === 'impressum' ? 'page' : undefined">Impressum</a>
  </footer>
</template>
