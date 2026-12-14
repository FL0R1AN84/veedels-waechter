<script setup lang="ts">
import { ArrowUpRight, CircleAlert, ShieldCheck } from '@lucide/vue';
import { computed } from 'vue';
import type { Location, WarningResponse } from '../../types';
import { dwdWarningsUrl } from '../../utils/location';

const props = defineProps<{
  warnings: WarningResponse | null;
  error: string;
  location: Location | null;
}>();

const hasWarnings = computed(() => !!props.warnings?.warnings.length);
const warningClass = computed(() => {
  if (props.error) return 'unavailable';
  if (!props.warnings) return 'loading';
  if (!hasWarnings.value) return 'clear';
  const severities = props.warnings.warnings.map((item) => item.severity?.toLowerCase());
  if (severities.includes('extreme')) return 'extreme';
  if (severities.includes('severe')) return 'severe';
  if (severities.includes('moderate')) return 'moderate';
  if (severities.includes('minor')) return 'minor';
  return 'moderate';
});

function formatDataTime(value: string) {
  const localModelTime = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})$/);
  if (localModelTime) return `${localModelTime[3]}.${localModelTime[2]}. ${localModelTime[4]}`;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat('de-DE', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Europe/Berlin',
      }).format(date);
}
</script>

<template>
  <div class="warning-strip" :class="`warning-${warningClass}`">
    <span v-if="hasWarnings" class="warning-symbol warning-alert"><CircleAlert :size="19" /></span>
    <span v-else-if="warnings" class="warning-symbol warning-clear-symbol"><ShieldCheck :size="19" /></span>
    <span v-else class="warning-symbol" aria-hidden="true"></span>
    <div>
      <strong>Wetterwarnungen für {{ location?.label ?? 'Köln' }}</strong>
      <p v-if="error">{{ error }} Bitte direkt beim DWD prüfen.</p>
      <p v-else-if="warnings?.warnings.length">
        {{ warnings.warnings.map((item) => item.headline).join(' · ') }} · Stand
        {{ formatDataTime(warnings.updated) }} Uhr.
      </p>
      <p v-else-if="warnings">Keine DWD-Warnungen gemeldet. Stand {{ formatDataTime(warnings.updated) }} Uhr.</p>
      <p v-else>Warnungen werden geladen …</p>
    </div>
    <a :href="dwdWarningsUrl(location)" target="_blank" rel="noopener noreferrer"
      >Zum DWD <ArrowUpRight :size="15" class="external-link-icon"
    /></a>
  </div>
</template>
