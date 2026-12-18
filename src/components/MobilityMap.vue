<script setup lang="ts">
import { LocateFixed, Navigation } from '@lucide/vue';
import L from 'leaflet';
import { onMounted, onUnmounted, ref, watch } from 'vue';
import type { Location, Mobility, MobilityRadius, MobilityType } from '../types';

type Station = NonNullable<Mobility['stations']>[number];

const props = defineProps<{
  location: Location | null;
  vehicles: Mobility['vehicles'];
  stations: Station[];
  stationLabel: (station: Station) => string;
  selectingLocation: boolean;
  locationError: string;
  radius: MobilityRadius;
  selectedTypes: MobilityType[];
  statusExpired: boolean;
  staleProviders: string[];
}>();

const emit = defineEmits<{
  pickLocation: [lat: number, lon: number];
  cancelLocation: [];
}>();
const mapElement = ref<HTMLElement | null>(null);
const isDesktop = ref(window.innerWidth > 700);
let map: L.Map | null = null;
let markers: L.LayerGroup | null = null;
let locationMarker: L.Marker | null = null;
let resizeObserver: ResizeObserver | null = null;
const externalLinkIcon =
  '<svg class="external-link-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h10v10"/><path d="M7 17 17 7"/></svg>';

function updateView() {
  if (!map) return;
  if (!props.location) {
    locationMarker?.remove();
    locationMarker = null;
    map.setView([50.938, 6.96], 12, { animate: false });
    return;
  }
  const coordinates: L.LatLngExpression = [props.location.lat, props.location.lon];
  if (locationMarker) locationMarker.setLatLng(coordinates);
  else {
    locationMarker = L.marker(coordinates, {
      icon: L.divIcon({ className: 'location-marker', iconSize: [24, 24], iconAnchor: [12, 12] }),
      interactive: false,
      keyboard: false,
    }).addTo(map);
  }
  map.setView(coordinates, (props.radius <= 500 ? 15 : 14) + Number(isDesktop.value), { animate: false });
}

function updateViewportZoom() {
  const desktop = window.innerWidth > 700;
  if (desktop === isDesktop.value) return;
  isDesktop.value = desktop;
  updateView();
}

function updateMarkers() {
  if (!map || !markers) return;
  markers.clearLayers();
  if (!props.location) return;
  const grouped = new Map<string, { lat: number; lon: number; provider: string; type: string; count: number }>();
  for (const vehicle of props.vehicles) {
    const key = `${vehicle.provider}:${vehicle.type}:${vehicle.lat}:${vehicle.lon}`;
    const group = grouped.get(key);
    if (group) group.count++;
    else grouped.set(key, { ...vehicle, count: 1 });
  }
  for (const item of grouped.values()) {
    const marker = L.circleMarker([item.lat, item.lon], {
      radius: item.count > 1 ? 10 : 7,
      color: '#ffffff',
      weight: 2,
      fillColor: item.type === 'bike' ? '#e42a2d' : '#2d8276',
      fillOpacity: 1,
    });
    const popup = document.createElement('span');
    const vehicleType = item.type === 'bike' ? (item.count > 1 ? 'Fahrräder' : 'Fahrrad') : 'E-Scooter';
    const staleLabel = props.staleProviders.includes(item.provider) ? ' (veraltete Daten)' : '';
    popup.textContent = `${item.provider} · ${item.count > 1 ? `${item.count} ` : ''}${vehicleType}${staleLabel}`;
    marker.bindPopup(popup);
    marker.addTo(markers);
  }
  for (const station of props.stations) {
    const marker = L.circleMarker([station.lat, station.lon], {
      radius: 8,
      color: '#ffffff',
      weight: 2,
      fillColor: '#3a1768',
      fillOpacity: 1,
    });
    const popup = document.createElement('span');
    popup.textContent = props.stationLabel(station);
    const url = station.url || (station.provider === 'Flinkster' ? 'https://www.flinkster.de/de/koeln' : undefined);
    if (url) {
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'https:' || parsed.username || parsed.password || url.includes('\\')) {
          throw new TypeError('Invalid station URL');
        }
        const link = document.createElement('a');
        link.href = parsed.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = station.url ? 'Zur Station ' : 'Flinkster-Standorte in Köln ';
        link.insertAdjacentHTML('beforeend', externalLinkIcon);
        popup.append(document.createElement('br'), link);
      } catch (error) {
        if (!(error instanceof TypeError)) throw error;
        console.warn('Ungültiger Stationslink');
      }
    }
    marker.bindPopup(popup);
    marker.addTo(markers);
  }
}

onMounted(() => {
  if (!mapElement.value) return;
  window.addEventListener('resize', updateViewportZoom);
  map = L.map(mapElement.value, {
    scrollWheelZoom: true,
    zoomControl: false,
    zoomAnimation: false,
    preferCanvas: true,
    attributionControl: false,
  }).setView([50.938, 6.96], 12);
  L.control
    .attribution({
      prefix: `<a href="https://leafletjs.com" target="_blank" rel="noopener noreferrer">Leaflet ${externalLinkIcon}</a>`,
    })
    .addTo(map);
  L.control.zoom({ position: 'bottomright', zoomInTitle: 'Hineinzoomen', zoomOutTitle: 'Herauszoomen' }).addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: `&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap-Mitwirkende ${externalLinkIcon}</a>`,
  }).addTo(map);
  map.on('click', (event) => {
    if (props.selectingLocation) emit('pickLocation', event.latlng.lat, event.latlng.lng);
  });
  markers = L.layerGroup().addTo(map);
  updateView();
  updateMarkers();
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => map?.invalidateSize({ animate: false, debounceMoveend: true }));
    resizeObserver.observe(mapElement.value);
  }
});
watch([() => props.location, () => props.radius], updateView);
watch(
  [
    () => props.location,
    () => props.vehicles,
    () => props.stations,
    () => props.statusExpired,
    () => props.staleProviders,
  ],
  updateMarkers
);
onUnmounted(() => {
  window.removeEventListener('resize', updateViewportZoom);
  resizeObserver?.disconnect();
  map?.remove();
});
</script>

<template>
  <div class="map-wrap" :class="{ 'map-selecting': selectingLocation }">
    <div ref="mapElement" class="map" aria-label="Karte mit Sharing-Angeboten" />
    <div v-if="selectingLocation" class="map-select-notice">
      <div>{{ locationError || 'Tippe auf deinen Standort in Köln.' }}</div>
      <button type="button" @click="emit('cancelLocation')">Abbrechen</button>
    </div>
    <div v-else-if="!location" class="map-overlay">
      <Navigation :size="20" /><span>Wähle einen Standort, um Angebote in deiner Nähe zu sehen.</span>
    </div>
    <button
      v-if="location"
      class="map-recenter"
      type="button"
      title="Karte auf Standort zentrieren"
      aria-label="Karte auf Standort zentrieren"
      @click="updateView"
    >
      <LocateFixed :size="19" />
    </button>
    <div v-if="location || selectedTypes.length" class="map-legend">
      <span v-if="location"><i class="legend-location"></i> Standort</span
      ><span v-if="selectedTypes.includes('bike')"><i class="legend-bike"></i> Fahrrad</span
      ><span v-if="selectedTypes.includes('scooter')"><i class="legend-scooter"></i> E-Scooter</span
      ><span v-if="selectedTypes.includes('car')"><i class="legend-car"></i> Carsharing</span>
    </div>
  </div>
</template>
