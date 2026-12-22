<script setup lang="ts">
import { ArrowUpRight, TrainFront } from '@lucide/vue';
</script>

<template>
  <article class="veedel-highlight">
    <div class="card-top">
      <span class="veedel-highlight-icon transit-icon"><TrainFront :size="19" /></span>
      <h3>Störungen &amp; Baustellen</h3>
    </div>
    <p>Aktuelle KVB-Störungen und geplante Baustellen direkt beim Verkehrsunternehmen prüfen.</p>
    <div class="veedel-highlight-links">
      <a href="https://www.kvb.koeln/fahrtinfo/betriebslage/bahn/" target="_blank" rel="noopener noreferrer">Bahn <ArrowUpRight :size="14" class="external-link-icon" /></a>
      <a href="https://www.kvb.koeln/fahrtinfo/betriebslage/bus/" target="_blank" rel="noopener noreferrer">Bus <ArrowUpRight :size="14" class="external-link-icon" /></a>
      <a href="https://www.kvb.koeln/fahrtinfo/baustellen/index.html" target="_blank" rel="noopener noreferrer">Baustellen <ArrowUpRight :size="14" class="external-link-icon" /></a>
    </div>
  </article>
</template>
