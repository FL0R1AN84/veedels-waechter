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
const warningHeadlines = computed(() =>
  props.warnings?.warnings.map((item) => item.headline.trim()).filter(Boolean).join(' · ') ?? ''
);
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
</script>

<template>
  <div class="warning-strip" :class="`warning-${warningClass}`">
    <span v-if="hasWarnings" class="warning-symbol warning-alert"><CircleAlert :size="19" /></span>
    <span v-else-if="warnings" class="warning-symbol warning-clear-symbol"><ShieldCheck :size="19" /></span>
    <span v-else class="warning-symbol" aria-hidden="true"></span>
    <div>
      <strong v-if="error">Warnungen gerade nicht abrufbar</strong>
      <strong v-else-if="hasWarnings">Wetterwarnung liegt vor</strong>
      <strong v-else-if="warnings">Keine Wetterwarnung</strong>
      <strong v-else>Warnungen werden geladen …</strong>
      <p v-if="error">{{ error }} Bitte direkt beim DWD prüfen.</p>
      <p v-else-if="warningHeadlines">{{ warningHeadlines }}</p>
    </div>
    <a :href="dwdWarningsUrl(location)" target="_blank" rel="noopener noreferrer"
      >Zum DWD <ArrowUpRight :size="15" class="external-link-icon"
    /></a>
  </div>
</template>
