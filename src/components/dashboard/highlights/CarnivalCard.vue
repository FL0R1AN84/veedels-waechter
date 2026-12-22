<script setup lang="ts">
import { ArrowUpRight, PartyPopper } from '@lucide/vue';
import { computed } from 'vue';
import { veedelEvents } from '../../../data/veedel-events';
import type { Location } from '../../../types';
import { carnivalInfo } from '../../../utils/cologne-events';
import { neighborhoodsForLocation, veedelEventsForLocation } from '../../../utils/veedel-events';

const props = defineProps<{ now: Date; location: Location | null }>();
const carnival = computed(() => carnivalInfo(props.now));
const carnivalNeighborhoods = computed(() => neighborhoodsForLocation(props.location));
const localCarnivalEvents = computed(() =>
  veedelEventsForLocation(veedelEvents, props.location).filter((event) => event.type === 'carnival-procession')
);
const formattedDate = (date: Date) =>
  new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(date);
const weekday = (date: Date) =>
  new Intl.DateTimeFormat('de-DE', { weekday: 'long', timeZone: 'Europe/Berlin' }).format(date);
const formattedEventDate = (date: string, includeYear = true) =>
  new Intl.DateTimeFormat('de-DE', {
    day: 'numeric',
    month: 'long',
    ...(includeYear ? { year: 'numeric' } : {}),
    timeZone: 'Europe/Berlin',
  }).format(new Date(`${date}T12:00:00+01:00`));
const formattedEventPeriod = (date: string, endDate?: string) =>
  endDate
    ? `${formattedEventDate(date, date.slice(0, 4) !== endDate.slice(0, 4))} – ${formattedEventDate(endDate)}`
    : formattedEventDate(date);
</script>

<template>
  <article class="veedel-highlight">
    <div class="card-top">
      <span class="veedel-highlight-icon carnival-icon"><PartyPopper :size="19" /></span>
      <h3>Karneval</h3>
    </div>
    <strong class="veedel-highlight-stat" v-if="carnival.phase === 'before'">
      Noch {{ carnival.daysRemaining }} Tage bis Weiberfastnacht
    </strong>
    <strong class="veedel-highlight-stat" v-else-if="carnival.phase === 'during'">Karneval läuft</strong>
    <strong class="veedel-highlight-stat" v-else-if="carnival.daysRemaining === 0">Heute ist der 11.11.</strong>
    <strong class="veedel-highlight-stat" v-else>Noch {{ carnival.daysRemaining }} Tage bis zum 11.11.</strong>
    <p v-if="carnival.phase === 'during'">
      Heute ist {{ weekday(props.now) }} · noch {{ carnival.daysUntilAshWednesday }} Tage bis Aschermittwoch.
    </p>
    <p v-else-if="carnival.phase === 'before'">Weiberfastnacht am {{ formattedDate(carnival.date) }}.</p>
    <p v-else>{{ carnival.daysRemaining === 0 ? 'Alaaf!' : `Am ${formattedDate(carnival.date)}.` }}</p>
    <strong class="veedel-event-heading">Karnevalszüge im Veedel</strong>
    <template v-if="location">
      <p v-if="carnivalNeighborhoods.length">Berücksichtigt: {{ carnivalNeighborhoods.join(' und ') }}.</p>
      <p v-else>Für deine Adresse ist noch kein Veedel hinterlegt.</p>
      <ul v-if="localCarnivalEvents.length" class="veedel-event-list">
        <li v-for="event in localCarnivalEvents" :key="event.id">
          <strong>{{ event.title }}</strong>
          <span>{{ formattedEventPeriod(event.date, event.endDate) }}<template v-if="event.time"> · {{ event.time }}</template></span>
          <div class="veedel-event-sources">
            <a :href="event.sourceUrl" target="_blank" rel="noopener noreferrer">{{ event.sourceName }} <ArrowUpRight :size="14" class="external-link-icon" /></a>
            <a v-if="event.routeSourceUrl" :href="event.routeSourceUrl" target="_blank" rel="noopener noreferrer">Zugweg <ArrowUpRight :size="14" class="external-link-icon" /></a>
          </div>
        </li>
      </ul>
      <p v-else>Für diese Veedel sind noch keine bestätigten Zugtermine eingetragen.</p>
    </template>
    <p v-else>Wähle deinen Standort, damit Termine für dein Veedel angezeigt werden können.</p>
    <a class="card-link" href="https://www.stadt-koeln.de/leben-in-koeln/freizeit-natur-sport/karneval/termine-der-karnevalssession" target="_blank" rel="noopener noreferrer">
      Session-Termine der Stadt Köln <ArrowUpRight :size="15" class="external-link-icon" />
    </a>
  </article>
</template>
