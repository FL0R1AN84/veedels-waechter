<script setup lang="ts">
import { ArrowUpRight, MapPin } from '@lucide/vue';
import type { PoolHours } from '../../types';
import { formatDistance } from '../../utils/location';

interface Pool {
  name: string;
  slug: string;
  distance: number;
}

defineProps<{
  pool: Pool | null;
  hours: PoolHours | null;
  error: string;
  todayKey: string;
}>();
</script>

<template>
  <article class="dashboard-card pool-card">
    <div class="card-top">
      <span class="card-icon pool-icon">
        <svg
          width="21"
          height="21"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M5 7h9a4 4 0 0 1 4 4c0 3-1.5 5-3.5 5-2.5 0-2-3-5-3s-2.5 3-5 3C2.5 16 1 14 1 11a4 4 0 0 1 4-4z" />
          <path d="M18 10h3M21 2v12c0 2-1 3-2 4l-3 3h-5M9 19h2v3H9z" />
        </svg>
      </span>
      <h3 class="card-kicker">Schwimmbad</h3>
    </div>
    <template v-if="pool">
      <div class="pool-name">{{ pool.name }}</div>
      <p class="pool-distance"><MapPin :size="14" /> {{ formatDistance(pool.distance) }} Luftlinie entfernt</p>
      <div v-if="hours" class="pool-hours">
        <span>{{ hours.date === todayKey ? 'HEUTE' : `STAND ${hours.date}` }}</span>
        <div v-for="item in hours.hours" :key="item.name">
          <strong>{{ item.name.replace(pool.name, '').replace('Öffnungszeiten', '').trim() || 'Schwimmbad' }}</strong
          ><b>{{ item.closed ? 'Geschlossen' : item.periods.join(', ') + ' Uhr' }}</b>
        </div>
      </div>
      <p v-else class="card-placeholder compact">{{ error || 'Öffnungszeiten werden geladen …' }}</p>
      <p class="card-footnote">Änderungen und Schließungen beim Bad prüfen.</p>
      <a
        class="card-link"
        :href="`https://koelnbaeder.de/baeder/${pool.slug}/#oeffnungszeiten`"
        target="_blank"
        rel="noopener noreferrer"
        >Öffnungszeiten & Hinweise <ArrowUpRight :size="15" class="external-link-icon"
      /></a>
    </template>
    <p v-else class="card-placeholder">Wähle deinen Standort und finde das nächste KölnBad.</p>
  </article>
</template>
