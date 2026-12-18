<script setup lang="ts">
import { ArrowDown, ArrowRight, ArrowUp, ArrowUpRight, Waves } from '@lucide/vue';
import { computed } from 'vue';
import type { Water } from '../../types';
import { dataSourceFailureDescription } from '../../services/api';

const props = defineProps<{ water: Water | null; error: string }>();

const trend = computed(() => {
  const current = props.water;
  if (!current || !Number.isFinite(current.value) || !Array.isArray(current.history)) return null;
  const currentTime = Date.parse(current.timestamp);
  if (!Number.isFinite(currentTime)) return null;
  const previous = current.history.reduce<NonNullable<Water['history']>[number] | null>((latest, measurement) => {
    if (!measurement || typeof measurement.timestamp !== 'string') return latest;
    const time = Date.parse(measurement.timestamp);
    if (
      !Number.isFinite(measurement.value) ||
      !Number.isFinite(time) ||
      time >= currentTime ||
      currentTime - time > 3600000
    )
      return latest;
    return !latest || time > Date.parse(latest.timestamp) ? measurement : latest;
  }, null);
  if (!previous) return null;
  return current.value > previous.value ? 'rising' : current.value < previous.value ? 'falling' : 'steady';
});
const trendLabel = computed(() =>
  trend.value === 'rising' ? 'Pegel steigt' : trend.value === 'falling' ? 'Pegel fällt' : 'Pegel gleichbleibend'
);
const trendUnavailableLabel = computed(() => {
  const reason = props.water?.historyError;
  const description = reason ? dataSourceFailureDescription(reason) : undefined;
  return description ? `Trend nicht verfügbar: ${description}` : 'Trend nicht verfügbar';
});
</script>

<template>
  <article class="dashboard-card water-card">
    <div class="card-top">
      <span class="card-icon water-icon"><Waves :size="21" /></span>
      <h3 class="card-kicker">Rheinpegel</h3>
    </div>
    <template v-if="water">
      <div class="water-value">
        <div>{{ Math.round(water.value) }} <span>cm</span></div>
        <span v-if="trend" class="water-trend" role="img" :aria-label="trendLabel" :title="trendLabel">
          <component
            :is="trend === 'rising' ? ArrowUp : trend === 'falling' ? ArrowDown : ArrowRight"
            :size="52"
            :stroke-width="1.25"
            aria-hidden="true"
          />
        </span>
      </div>
      <p class="water-description">
        Wasserstand am Pegel Köln · {{ trend ? 'Trend zur vorherigen Messung' : trendUnavailableLabel }}
      </p>
      <div class="water-graphic" aria-hidden="true">
        <svg viewBox="0 0 260 40" preserveAspectRatio="none">
          <path
            d="M0 22C30 5 38 39 68 22S106 5 136 22 174 39 204 22 238 5 260 19"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          />
          <path
            d="M0 32C30 15 38 49 68 32S106 15 136 32 174 49 204 32 238 15 260 29"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            opacity=".35"
          />
        </svg>
      </div>
      <p class="card-footnote">
        <a
          href="https://www.pegelonline.wsv.de/gast/stammdaten?pegelnr=2730010"
          target="_blank"
          rel="noopener noreferrer"
          >PEGELONLINE <ArrowUpRight :size="12" class="external-link-icon"
        /></a>
      </p>
    </template>
    <p v-else class="card-placeholder">{{ error || 'Pegelstand wird geladen …' }}</p>
  </article>
</template>
