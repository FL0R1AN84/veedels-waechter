<script setup lang="ts">
import { defineAsyncComponent, onMounted, onUnmounted, ref } from 'vue';
import type { Location, Mobility, MobilityRadius, MobilityType } from '../types';

const MapPanel = defineAsyncComponent(() => import('./MapPanel.vue'));

const props = defineProps<{
  location: Location | null;
  mobility: Mobility | null;
  loading: boolean;
  error: string;
  radius: MobilityRadius;
  selectedTypes: MobilityType[];
  excludedProviders: string[];
  selectingLocation: boolean;
  locationError: string;
}>();

const emit = defineEmits<{
  'update:radius': [value: MobilityRadius];
  'update:selectedTypes': [value: MobilityType[]];
  'update:excludedProviders': [value: string[]];
  refresh: [];
  pickLocation: [lat: number, lon: number];
  cancelLocation: [];
}>();

const section = ref<HTMLElement | null>(null);
const shouldLoad = ref(false);
let observer: IntersectionObserver | undefined;

onMounted(() => {
  if (!section.value) return;
  if (typeof IntersectionObserver === 'undefined') {
    shouldLoad.value = true;
    return;
  }
  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        shouldLoad.value = true;
        observer?.disconnect();
        observer = undefined;
      }
    },
    { rootMargin: '400px 0px' }
  );
  observer.observe(section.value);
});

onUnmounted(() => observer?.disconnect());

function onPickLocation(lat: number, lon: number) {
  emit('pickLocation', lat, lon);
}
</script>

<template>
  <div id="umgebung" ref="section" class="map-section">
    <MapPanel
      v-if="shouldLoad"
      embedded
      :location="props.location"
      :mobility="props.mobility"
      :loading="props.loading"
      :error="props.error"
      :radius="props.radius"
      :selected-types="props.selectedTypes"
      :excluded-providers="props.excludedProviders"
      :selecting-location="props.selectingLocation"
      :location-error="props.locationError"
      @update:radius="emit('update:radius', $event)"
      @update:selected-types="emit('update:selectedTypes', $event)"
      @update:excluded-providers="emit('update:excludedProviders', $event)"
      @refresh="emit('refresh')"
      @pick-location="onPickLocation"
      @cancel-location="emit('cancelLocation')"
    />
    <section v-else class="deferred-map-placeholder" aria-labelledby="deferred-map-title">
      <div class="section-heading map-heading">
        <div>
          <div class="eyebrow"><span class="eyebrow-line"></span> UNTERWEGS IM VEEDEL</div>
          <h2 id="deferred-map-title">Deine Umgebung<span class="red-dot">.</span></h2>
          <p>Mobil bleiben, ganz in deiner Nähe.</p>
        </div>
      </div>
      <div class="map-card" aria-hidden="true">
        <div class="map-wrap"></div>
        <div class="map-summary"></div>
      </div>
    </section>
  </div>
</template>
