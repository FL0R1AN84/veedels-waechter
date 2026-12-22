<script setup lang="ts">
import { ArrowUpRight, MessageSquareText } from '@lucide/vue';
</script>

<template>
  <article class="veedel-highlight">
    <div class="card-top">
      <span class="veedel-highlight-icon report-icon"><MessageSquareText :size="19" /></span>
      <h3>Etwas melden</h3>
    </div>
    <p>Schäden, Verschmutzung oder andere Anliegen direkt an die Stadt Köln melden.</p>
    <a class="card-link" href="https://sags-uns.stadt-koeln.de/report" target="_blank" rel="noopener noreferrer">
      Anliegen melden <ArrowUpRight :size="15" class="external-link-icon" />
    </a>
  </article>
</template>
