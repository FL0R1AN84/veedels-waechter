<script setup lang="ts">
import {
  ArrowUpRight,
  BusFront,
  CalendarDays,
  MessageSquareText,
  PartyPopper,
  RefreshCw,
  Ticket,
  TrainFront,
} from '@lucide/vue';
import { computed, nextTick, ref, watch } from 'vue';
import { veedelEvents } from '../../data/veedel-events';
import type { Location, Transit } from '../../types';
import { carnivalInfo, daysUntilCologneDate, nextCologneTag } from '../../utils/cologne-events';
import { formatDistance } from '../../utils/location';
import type { UpcomingVeedelEvent } from '../../utils/veedel-events';
import {
  maxVeedelEventPages,
  neighborhoodsForLocation,
  upcomingVeedelEventsForLocation,
  veedelEventsForLocation,
  veedelEventsPerPage,
} from '../../utils/veedel-events';

const props = defineProps<{
  now: Date
  location: Location | null
  transit: Transit | null
  transitError: string
  transitLoading: boolean
}>();
defineEmits<{ 'refresh-transit': [] }>();

const cologneTag = computed(() => {
  const date = nextCologneTag(props.now);
  return { date, daysRemaining: daysUntilCologneDate(date, props.now) };
});
const carnival = computed(() => carnivalInfo(props.now));
const carnivalNeighborhoods = computed(() => neighborhoodsForLocation(props.location));
const localCarnivalEvents = computed(() =>
  veedelEventsForLocation(veedelEvents, props.location).filter((event) => event.type === 'carnival-procession')
);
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
const eventCarousel = ref<HTMLDivElement | null>(null);
const activeEventPage = ref(0);
let eventTouchStart: { x: number; y: number } | null = null;
watch(eventPages, () => {
  activeEventPage.value = 0;
  void nextTick(() => {
    if (eventCarousel.value) eventCarousel.value.scrollLeft = 0;
  });
});
const updateActiveEventPage = (event: Event) => {
  const carousel = event.currentTarget;
  if (!(carousel instanceof HTMLDivElement)) return;
  activeEventPage.value = Math.min(
    eventPages.value.length - 1,
    Math.max(0, Math.round(carousel.scrollLeft / carousel.clientWidth))
  );
};
const scrollToEventPage = (pageIndex: number) => {
  const carousel = eventCarousel.value;
  if (!carousel || pageIndex < 0 || pageIndex >= eventPages.value.length) return;
  activeEventPage.value = pageIndex;
  carousel.scrollTo({ left: pageIndex * carousel.clientWidth, behavior: 'smooth' });
};
const handleEventWheel = (event: WheelEvent) => {
  if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
  const nextPage = activeEventPage.value + (event.deltaY > 0 ? 1 : -1);
  if (nextPage < 0 || nextPage >= eventPages.value.length) return;
  event.preventDefault();
  scrollToEventPage(nextPage);
};
const handleEventTouchStart = (event: TouchEvent) => {
  const touch = event.changedTouches[0];
  eventTouchStart = touch ? { x: touch.clientX, y: touch.clientY } : null;
};
const handleEventTouchMove = (event: TouchEvent) => {
  const touch = event.changedTouches[0];
  if (!touch || !eventTouchStart) return;
  const deltaX = touch.clientX - eventTouchStart.x;
  const deltaY = touch.clientY - eventTouchStart.y;
  if (Math.abs(deltaY) <= Math.abs(deltaX) || Math.abs(deltaY) < 10) return;
  const nextPage = activeEventPage.value + (deltaY < 0 ? 1 : -1);
  if (nextPage >= 0 && nextPage < eventPages.value.length) event.preventDefault();
};
const handleEventTouchEnd = (event: TouchEvent) => {
  const touch = event.changedTouches[0];
  if (!touch || !eventTouchStart) return;
  const deltaX = touch.clientX - eventTouchStart.x;
  const deltaY = touch.clientY - eventTouchStart.y;
  eventTouchStart = null;
  if (Math.abs(deltaY) <= Math.abs(deltaX) || Math.abs(deltaY) < 40) return;
  scrollToEventPage(activeEventPage.value + (deltaY < 0 ? 1 : -1));
};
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
const formattedEventSummary = (event: UpcomingVeedelEvent) =>
  [
    formattedEventPeriod(event.date, event.endDate),
    event.time,
    event.distanceMeters !== undefined ? `${formatDistance(event.distanceMeters)} entfernt` : '',
  ]
    .filter(Boolean)
    .join(' · ');

const transitDepartures = computed(() => {
  if (!props.transit) return [];
  return [...props.transit.bus, ...props.transit.tram]
    .sort((a, b) => a.countdown - b.countdown)
    .slice(0, 10);
});
const transitPages = computed(() => {
  const pages: typeof transitDepartures.value[] = [];
  for (let index = 0; index < transitDepartures.value.length; index += 2) {
    pages.push(transitDepartures.value.slice(index, index + 2));
  }
  return pages.slice(0, 5);
});
const transitCarousel = ref<HTMLDivElement | null>(null);
const activeTransitPage = ref(0);
let transitTouchStart: { x: number; y: number } | null = null;
watch(transitPages, () => {
  activeTransitPage.value = 0;
  void nextTick(() => {
    if (transitCarousel.value) transitCarousel.value.scrollLeft = 0;
  });
});
const updateActiveTransitPage = (event: Event) => {
  const carousel = event.currentTarget;
  if (!(carousel instanceof HTMLDivElement)) return;
  activeTransitPage.value = Math.min(
    transitPages.value.length - 1,
    Math.max(0, Math.round(carousel.scrollLeft / carousel.clientWidth))
  );
};
const scrollToTransitPage = (pageIndex: number) => {
  const carousel = transitCarousel.value;
  if (!carousel || pageIndex < 0 || pageIndex >= transitPages.value.length) return;
  activeTransitPage.value = pageIndex;
  carousel.scrollTo({ left: pageIndex * carousel.clientWidth, behavior: 'smooth' });
};
const handleTransitWheel = (event: WheelEvent) => {
  if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
  const nextPage = activeTransitPage.value + (event.deltaY > 0 ? 1 : -1);
  if (nextPage < 0 || nextPage >= transitPages.value.length) return;
  event.preventDefault();
  scrollToTransitPage(nextPage);
};
const handleTransitTouchStart = (event: TouchEvent) => {
  const touch = event.changedTouches[0];
  transitTouchStart = touch ? { x: touch.clientX, y: touch.clientY } : null;
};
const handleTransitTouchMove = (event: TouchEvent) => {
  const touch = event.changedTouches[0];
  if (!touch || !transitTouchStart) return;
  const deltaX = touch.clientX - transitTouchStart.x;
  const deltaY = touch.clientY - transitTouchStart.y;
  if (Math.abs(deltaY) <= Math.abs(deltaX) || Math.abs(deltaY) < 10) return;
  const nextPage = activeTransitPage.value + (deltaY < 0 ? 1 : -1);
  if (nextPage >= 0 && nextPage < transitPages.value.length) event.preventDefault();
};
const handleTransitTouchEnd = (event: TouchEvent) => {
  const touch = event.changedTouches[0];
  if (!touch || !transitTouchStart) return;
  const deltaX = touch.clientX - transitTouchStart.x;
  const deltaY = touch.clientY - transitTouchStart.y;
  transitTouchStart = null;
  if (Math.abs(deltaY) <= Math.abs(deltaX) || Math.abs(deltaY) < 40) return;
  scrollToTransitPage(activeTransitPage.value + (deltaY < 0 ? 1 : -1));
};
const formattedDepartureTime = (departure: string) =>
  new Intl.DateTimeFormat('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Berlin',
  }).format(new Date(departure));
const transitLabel = (value: string) =>
  value
    .replace(/^Köln\s+/u, '')
    .replace(/^Raderthal,\s*Köln\s*/u, '')
    .replace(/^Zollstock,\s*/u, '');
</script>

<template>
  <section id="termine" class="veedel-highlights" aria-labelledby="veedel-highlights-title">
    <div class="section-heading">
      <div>
        <div class="eyebrow"><span class="eyebrow-line"></span> IN KÖLN</div>
        <h2 id="veedel-highlights-title">Termine und Hinweise<span class="red-dot">.</span></h2>
        <p>Termine, Meldungen und aktuelle Hinweise für Köln.</p>
      </div>
    </div>

    <div class="veedel-highlights-grid">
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
              <span
                >{{ formattedEventPeriod(event.date, event.endDate)
                }}<template v-if="event.time"> · {{ event.time }}</template></span
              >
              <div class="veedel-event-sources">
                <a :href="event.sourceUrl" target="_blank" rel="noopener noreferrer">
                  {{ event.sourceName }} <ArrowUpRight :size="14" class="external-link-icon" />
                </a>
                <a v-if="event.routeSourceUrl" :href="event.routeSourceUrl" target="_blank" rel="noopener noreferrer">
                  Zugweg <ArrowUpRight :size="14" class="external-link-icon" />
                </a>
              </div>
            </li>
          </ul>
          <p v-else>Für diese Veedel sind noch keine bestätigten Zugtermine eingetragen.</p>
        </template>
        <p v-else>Wähle deinen Standort, damit Termine für dein Veedel angezeigt werden können.</p>
        <a
          class="card-link"
          href="https://www.stadt-koeln.de/leben-in-koeln/freizeit-natur-sport/karneval/termine-der-karnevalssession"
          target="_blank"
          rel="noopener noreferrer"
          >Session-Termine der Stadt Köln <ArrowUpRight :size="15" class="external-link-icon"
        /></a>
      </article>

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
            @touchcancel.passive="eventTouchStart = null"
          >
            <div
              v-for="(page, pageIndex) in eventPages"
              :key="pageIndex"
              class="veedel-event-page"
              role="group"
              :aria-label="`Seite ${pageIndex + 1} von ${eventPages.length}`"
            >
              <ul class="veedel-event-list">
                <li v-for="(event, eventIndex) in page" :key="event.id">
                  <span
                    v-if="pageIndex * veedelEventsPerPage + eventIndex === firstOtherVeedelIndex"
                    class="veedel-event-group-label"
                    >Termine aus anderen Veedeln</span
                  >
                  <strong>{{ event.title }}</strong>
                  <span>{{ formattedEventSummary(event) }}</span>
                  <a :href="event.sourceUrl" target="_blank" rel="noopener noreferrer">
                    {{ event.sourceName }} <ArrowUpRight :size="14" class="external-link-icon" />
                  </a>
                  <a v-if="event.additionalSource" :href="event.additionalSource.url" target="_blank" rel="noopener noreferrer">
                    {{ event.additionalSource.name }} <ArrowUpRight :size="14" class="external-link-icon" />
                  </a>
                </li>
              </ul>
            </div>
          </div>
          <nav v-if="eventPages.length > 1" class="veedel-event-page-dots" aria-label="Veranstaltungsseiten">
            <button
              v-for="(_, pageIndex) in eventPages"
              :key="pageIndex"
              type="button"
              :class="{ 'is-active': activeEventPage === pageIndex }"
              :aria-label="`Seite ${pageIndex + 1} von ${eventPages.length}`"
              :aria-current="activeEventPage === pageIndex ? 'page' : undefined"
              @click="scrollToEventPage(pageIndex)"
            ></button>
          </nav>
        </div>
        <p v-else-if="location" class="veedel-event-empty-state" role="status">
          Für deine Umgebung sind noch keine kommenden Veranstaltungen eingetragen.
        </p>
        <a class="card-link" href="https://www.koeln.de/veranstaltungen/" target="_blank" rel="noopener noreferrer"
          >Weitere Veranstaltungen entdecken <ArrowUpRight :size="15" class="external-link-icon"
        /></a>
      </article>

      <article class="veedel-highlight">
        <div class="card-top">
          <span class="veedel-highlight-icon report-icon"><MessageSquareText :size="19" /></span>
          <h3>Etwas melden</h3>
        </div>
        <p>Schäden, Verschmutzung oder andere Anliegen direkt an die Stadt Köln melden.</p>
        <a class="card-link" href="https://sags-uns.stadt-koeln.de/report" target="_blank" rel="noopener noreferrer"
          >Anliegen melden <ArrowUpRight :size="15" class="external-link-icon"
        /></a>
      </article>

      <article class="veedel-highlight">
        <div class="card-top">
          <span class="veedel-highlight-icon transit-icon"><TrainFront :size="19" /></span>
          <h3>Störungen &amp; Baustellen</h3>
        </div>
        <p>Aktuelle KVB-Störungen und geplante Baustellen direkt beim Verkehrsunternehmen prüfen.</p>
        <div class="veedel-highlight-links">
          <a href="https://www.kvb.koeln/fahrtinfo/betriebslage/bahn/" target="_blank" rel="noopener noreferrer"
            >Bahn <ArrowUpRight :size="14" class="external-link-icon"
          /></a>
          <a href="https://www.kvb.koeln/fahrtinfo/betriebslage/bus/" target="_blank" rel="noopener noreferrer"
            >Bus <ArrowUpRight :size="14" class="external-link-icon"
          /></a>
          <a href="https://www.kvb.koeln/fahrtinfo/baustellen/index.html" target="_blank" rel="noopener noreferrer"
            >Baustellen <ArrowUpRight :size="14" class="external-link-icon"
          /></a>
        </div>
      </article>

      <article class="veedel-highlight transit-highlight">
        <div class="card-top">
          <span class="veedel-highlight-icon transit-departure-icon"><BusFront :size="19" /></span>
          <h3>Nächste Abfahrten</h3>
          <button
            class="text-button transit-refresh"
            type="button"
            aria-label="Abfahrten aktualisieren"
            :disabled="transitLoading"
            @click="$emit('refresh-transit')"
          >
            <RefreshCw :size="14" :class="{ spinning: transitLoading }" />
          </button>
        </div>
        <template v-if="location">
          <p v-if="transitLoading && !transit" class="transit-status">Abfahrten werden geladen …</p>
          <p v-else-if="transitError" class="transit-status" role="status">{{ transitError }}</p>
          <template v-else-if="transit">
            <div v-if="transitPages.length" class="transit-departure-carousel">
              <div
                ref="transitCarousel"
                class="transit-departure-pages"
                role="region"
                aria-label="Abfahrten"
                tabindex="0"
                @wheel="handleTransitWheel"
                @scroll.passive="updateActiveTransitPage"
                @touchstart.passive="handleTransitTouchStart"
                @touchmove="handleTransitTouchMove"
                @touchend.passive="handleTransitTouchEnd"
                @touchcancel.passive="transitTouchStart = null"
              >
                <div
                  v-for="(page, pageIndex) in transitPages"
                  :key="pageIndex"
                  class="transit-departure-page"
                  role="group"
                  :aria-label="`Seite ${pageIndex + 1} von ${transitPages.length}`"
                >
                  <div v-for="departure in page" :key="`${departure.type}-${departure.line}-${departure.departure}`" class="transit-departure">
                    <BusFront v-if="departure.type === 'bus'" :size="15" />
                    <TrainFront v-else :size="15" />
                    <div>
                      <strong>{{ departure.type === 'bus' ? 'Bus' : 'Bahn' }} {{ departure.line }} · {{ transitLabel(departure.stopName) }}</strong>
                      <span>nach {{ transitLabel(departure.direction) }}</span>
                      <span>
                        {{ formattedDepartureTime(departure.departure) }} Uhr · in {{ departure.countdown }} Min.
                        <b v-if="departure.delay > 0" class="transit-delay">+{{ departure.delay }} Min.</b>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
              <nav v-if="transitPages.length > 1" class="transit-departure-dots" aria-label="Abfahrtsseiten">
                <button
                  v-for="(_, pageIndex) in transitPages"
                  :key="pageIndex"
                  type="button"
                  :class="{ 'is-active': activeTransitPage === pageIndex }"
                  :aria-label="`Seite ${pageIndex + 1} von ${transitPages.length}`"
                  :aria-current="activeTransitPage === pageIndex ? 'page' : undefined"
                  @click="scrollToTransitPage(pageIndex)"
                ></button>
              </nav>
            </div>
            <p v-if="transitPages.length === 0" class="transit-status" role="status">
              In der unmittelbaren Umgebung wurde keine Abfahrt gefunden.
            </p>
          </template>
          <p v-else class="transit-status">Abfahrten werden geladen …</p>
        </template>
        <p v-else class="transit-status">Wähle deinen Standort, damit nahe Haltestellen angezeigt werden können.</p>
        <a
          class="card-link"
          href="https://www.kvb.koeln/fahrtinfo/"
          target="_blank"
          rel="noopener noreferrer"
          >Fahrplanauskunft <ArrowUpRight :size="15" class="external-link-icon"
        /></a>
      </article>
    </div>
  </section>
</template>
