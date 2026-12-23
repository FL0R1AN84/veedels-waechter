<script setup lang="ts">
import { ArrowUpRight, BusFront, RefreshCw, TrainFront } from '@lucide/vue';
import { computed } from 'vue';
import { useCarouselNavigation } from '../../../composables/useCarouselNavigation';
import type { Location, Transit } from '../../../types';

const props = defineProps<{
  location: Location | null;
  transit: Transit | null;
  transitError: string;
  transitLoading: boolean;
}>();
defineEmits<{ 'refresh-transit': [] }>();

const transitDepartures = computed(() =>
  props.transit
    ? [...props.transit.bus, ...props.transit.tram]
        .filter((departure) => departure.countdown >= 0 && departure.countdown <= 60)
        .sort((a, b) => a.countdown - b.countdown)
        .slice(0, 10)
    : []
);
const transitPages = computed(() => {
  const pages: (typeof transitDepartures.value)[] = [];
  for (let index = 0; index < transitDepartures.value.length; index += 2) {
    pages.push(transitDepartures.value.slice(index, index + 2));
  }
  return pages.slice(0, 5);
});
const {
  carousel: transitCarousel,
  activePage: activeTransitPage,
  updateActivePage: updateActiveTransitPage,
  scrollToPage: scrollToTransitPage,
  handleWheel: handleTransitWheel,
  handleTouchStart: handleTransitTouchStart,
  handleTouchMove: handleTransitTouchMove,
  handleTouchEnd: handleTransitTouchEnd,
  resetTouch: resetTransitTouch,
} = useCarouselNavigation(computed(() => transitPages.value.length));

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
            @touchcancel.passive="resetTransitTouch"
          >
            <div
              v-for="(page, pageIndex) in transitPages"
              :key="pageIndex"
              class="transit-departure-page"
              role="group"
              :aria-label="`Seite ${pageIndex + 1} von ${transitPages.length}`"
            >
              <div
                v-for="departure in page"
                :key="`${departure.type}-${departure.line}-${departure.departure}`"
                class="transit-departure"
              >
                <BusFront v-if="departure.type === 'bus'" :size="15" />
                <TrainFront v-else :size="15" />
                <div>
                  <strong
                    >{{ departure.type === 'bus' ? 'Bus' : 'Bahn' }} {{ departure.line }} ·
                    {{ transitLabel(departure.stopName) }}</strong
                  >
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
      href="https://www.kvb.koeln/fahrtinfo/fahrplanauskunft/index.html"
      target="_blank"
      rel="noopener noreferrer"
    >
      Fahrplanauskunft <ArrowUpRight :size="15" class="external-link-icon" />
    </a>
  </article>
</template>
