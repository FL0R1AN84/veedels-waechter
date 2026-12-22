<script setup lang="ts">
import { ArrowUpRight, CalendarDays } from '@lucide/vue';
import { computed } from 'vue';
import { daysUntilCologneDate, nextCologneTag } from '../../../utils/cologne-events';

const props = defineProps<{ now: Date }>();
const cologneTag = computed(() => {
  const date = nextCologneTag(props.now);
  return { date, daysRemaining: daysUntilCologneDate(date, props.now) };
});
const formattedDate = (date: Date) =>
  new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(date);
</script>

<template>
  <article class="veedel-highlight">
    <div class="card-top">
      <span class="veedel-highlight-icon cologne-tag-icon"><CalendarDays :size="19" /></span>
      <h3>KölnTag</h3>
    </div>
    <strong class="veedel-highlight-stat">
      {{ cologneTag.daysRemaining === 0 ? 'Heute' : `In ${cologneTag.daysRemaining} Tagen` }}
    </strong>
    <p>
      {{ formattedDate(cologneTag.date) }} · Freier Eintritt in die Sonderausstellungen und Ständigen Sammlungen der
      städtischen Museen für alle Kölner*innen.
    </p>
    <a
      class="card-link"
      href="https://www.museen.koeln/besuchen/programm/koelntag"
      target="_blank"
      rel="noopener noreferrer"
      >KölnTag-Programm <ArrowUpRight :size="15" class="external-link-icon"
    /></a>
  </article>
</template>
