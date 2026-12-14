<script setup lang="ts">
import { ArrowDown } from '@lucide/vue';
import BrandName from './BrandName.vue';

defineProps<{ version: string }>();
</script>

<template>
  <footer class="site-footer">
    <div>
      <strong><BrandName /></strong>
      <p>Mit ♥ für unser Kölle. · Version {{ version }}</p>
    </div>
    <div>
      <span>Dein Standort bleibt in deinem Browser gespeichert.</span
      ><small>Für Datenabfragen werden benötigte Angaben an die jeweiligen Dienste übermittelt.</small>
    </div>
    <div class="footer-navigation">
      <nav class="footer-links" aria-label="Rechtliche Informationen">
        <a href="/datenschutz/" rel="nofollow">Datenschutz</a>
        <a href="/impressum/" rel="nofollow">Impressum</a>
      </nav>
      <a href="#dashboard">Nach oben <ArrowDown :size="14" class="up-arrow" /></a>
    </div>
  </footer>
</template>
