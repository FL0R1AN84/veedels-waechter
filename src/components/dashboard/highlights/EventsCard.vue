<script setup lang="ts">
import { ArrowUpRight, Ticket } from '@lucide/vue';
import { computed } from 'vue';
import { veedelEvents } from '../../../data/veedel-events';
import type { Location } from '../../../types';
import { formatDistance } from '../../../utils/location';
import type { UpcomingVeedelEvent } from '../../../utils/veedel-events';
import {
  maxVeedelEventPages,
  upcomingVeedelEventsForLocation,
  veedelEventsPerPage,
} from '../../../utils/veedel-events';
import { useCarouselNavigation } from '../../../composables/useCarouselNavigation';

const props = defineProps<{ now: Date; location: Location | null }>();
const upcomingLocalEvents = computed(() => upcomingVeedelEventsForLocation(veedelEvents, props.location, props.now));
const firstOtherVeedelIndex = computed(() =>
  upcomingLocalEvents.value.findIndex((event) => event.isInOwnVeedel === false)
);
const eventPages = computed(() => {
  const pages: UpcomingVeedelEvent[][] = [];
  const events = upcomingLocalEvents.value.slice(0, veedelEventsPerPage * maxVeedelEventPages);
  for (let index = 0; index < events.length; index += veedelEventsPerPage) {
    pages.push(events.slice(index, index + veedelEventsPerPage));
  }
  return pages;
});
const {
  carousel: eventCarousel,
  activePage: activeEventPage,
  updateActivePage: updateActiveEventPage,
  scrollToPage: scrollToEventPage,
  handleWheel: handleEventWheel,
  handleTouchStart: handleEventTouchStart,
  handleTouchMove: handleEventTouchMove,
  handleTouchEnd: handleEventTouchEnd,
  resetTouch: resetEventTouch,
} = useCarouselNavigation(computed(() => eventPages.value.length));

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
const formattedEventSummary = (event: UpcomingVeedelEvent) =>
  [
    formattedEventPeriod(event.date, event.endDate),
    event.time,
    event.distanceMeters !== undefined ? `${formatDistance(event.distanceMeters)} entfernt` : '',
  ]
    .filter(Boolean)
    .join(' · ');
</script>

<template>
  <article class="veedel-highlight">
    <div class="card-top">
      <span class="veedel-highlight-icon events-icon"><Ticket :size="19" /></span>
      <h3>Veranstaltungen</h3>
    </div>
    <p v-if="location">Straßenfeste, Hofflohmärkte, Weihnachtsmärkte und weitere Veranstaltungen.</p>
    <p v-else>Wähle deinen Standort, damit lokale Veranstaltungen angezeigt werden können.</p>
    <div v-if="eventPages.length" class="veedel-event-carousel">
      <div
        ref="eventCarousel"
        class="veedel-event-pages"
        role="region"
        aria-label="Veranstaltungen"
        tabindex="0"
        @wheel="handleEventWheel"
        @scroll.passive="updateActiveEventPage"
        @touchstart.passive="handleEventTouchStart"
        @touchmove="handleEventTouchMove"
        @touchend.passive="handleEventTouchEnd"
        @touchcancel.passive="resetEventTouch"
      >
        <div v-for="(page, pageIndex) in eventPages" :key="pageIndex" class="veedel-event-page" role="group" :aria-label="`Seite ${pageIndex + 1} von ${eventPages.length}`">
          <ul class="veedel-event-list">
            <li v-for="(event, eventIndex) in page" :key="event.id">
              <span v-if="pageIndex * veedelEventsPerPage + eventIndex === firstOtherVeedelIndex" class="veedel-event-group-label">Termine aus anderen Veedeln</span>
              <strong>{{ event.title }}</strong>
              <span>{{ formattedEventSummary(event) }}</span>
              <a :href="event.sourceUrl" target="_blank" rel="noopener noreferrer">{{ event.sourceName }} <ArrowUpRight :size="14" class="external-link-icon" /></a>
              <a v-if="event.additionalSource" :href="event.additionalSource.url" target="_blank" rel="noopener noreferrer">{{ event.additionalSource.name }} <ArrowUpRight :size="14" class="external-link-icon" /></a>
            </li>
          </ul>
        </div>
      </div>
      <nav v-if="eventPages.length > 1" class="veedel-event-page-dots" aria-label="Veranstaltungsseiten">
        <button v-for="(_, pageIndex) in eventPages" :key="pageIndex" type="button" :class="{ 'is-active': activeEventPage === pageIndex }" :aria-label="`Seite ${pageIndex + 1} von ${eventPages.length}`" :aria-current="activeEventPage === pageIndex ? 'page' : undefined" @click="scrollToEventPage(pageIndex)"></button>
      </nav>
    </div>
    <p v-else-if="location" class="veedel-event-empty-state" role="status">Für deine Umgebung sind noch keine kommenden Veranstaltungen eingetragen.</p>
    <a class="card-link" href="https://www.koeln.de/veranstaltungen/" target="_blank" rel="noopener noreferrer">Weitere Veranstaltungen entdecken <ArrowUpRight :size="15" class="external-link-icon" /></a>
  </article>
</template>
