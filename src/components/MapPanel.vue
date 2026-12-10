<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Bike, CarFront, Navigation, RefreshCw, SlidersHorizontal } from '@lucide/vue'
import L from 'leaflet'
import type { Location, Mobility } from '../types'
import { formatDistance } from '../utils'

const props = defineProps<{
  location: Location | null
  mobility: Mobility | null
  loading: boolean
  error: string
  radius: number
  selectingLocation: boolean
  locationError: string
}>()
const emit = defineEmits<{
  'update:radius': [value: number]
  refresh: []
  pickLocation: [lat: number, lon: number]
  cancelLocation: []
}>()
const mapElement = ref<HTMLElement | null>(null)
const oldestUpdate = computed(() => {
  const timestamps = (props.mobility?.providers ?? [])
    .filter(provider => provider.available && provider.updated)
    .map(provider => Date.parse(provider.updated!))
    .filter(Number.isFinite)
  if (!timestamps.length) return ''
  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin',
  }).format(new Date(Math.min(...timestamps)))
})
let map: L.Map | null = null
let markers: L.LayerGroup | null = null
const externalLinkIcon = '<svg class="external-link-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h10v10"/><path d="M7 17 17 7"/></svg>'

function updateView() {
  if (!map) return
  if (!props.location) {
    map.setView([50.938, 6.96], 12, { animate: false })
    return
  }
  map.setView([props.location.lat, props.location.lon], props.radius <= 500 ? 15 : 14, { animate: false })
}

function updateMarkers() {
  if (!map || !markers) return
  markers.clearLayers()
  if (!props.location) return
  const grouped = new Map<string, { lat: number; lon: number; provider: string; type: string; count: number }>()
  for (const vehicle of props.mobility?.vehicles ?? []) {
    if (vehicle.distance > props.radius) continue
    const key = `${vehicle.provider}:${vehicle.lat}:${vehicle.lon}`
    const group = grouped.get(key)
    if (group) group.count++
    else grouped.set(key, { ...vehicle, count: 1 })
  }
  for (const item of grouped.values()) {
    const marker = L.circleMarker([item.lat, item.lon], {
      radius: item.count > 1 ? 10 : 7,
      color: '#ffffff',
      weight: 2,
      fillColor: item.type === 'bike' ? '#e42a2d' : '#2d8276',
      fillOpacity: 1,
    })
    const popup = document.createElement('span')
    popup.textContent = `${item.provider} · ${item.count > 1 ? `${item.count} ` : ''}${item.type === 'bike' ? 'Fahrrad' : 'E-Scooter'}${item.count > 1 ? 's' : ''}`
    marker.bindPopup(popup)
    marker.addTo(markers)
  }
}

onMounted(() => {
  if (!mapElement.value) return
  map = L.map(mapElement.value, {
    scrollWheelZoom: false,
    zoomControl: false,
    zoomAnimation: false,
    preferCanvas: true,
    attributionControl: false,
  }).setView([50.938, 6.96], 12)
  L.control.attribution({
    prefix: `<a href="https://leafletjs.com" target="_blank" rel="noopener noreferrer">Leaflet ${externalLinkIcon}</a>`,
  }).addTo(map)
  L.control.zoom({ position: 'bottomright', zoomInTitle: 'Hineinzoomen', zoomOutTitle: 'Herauszoomen' }).addTo(map)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: `&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap-Mitwirkende ${externalLinkIcon}</a>`,
  }).addTo(map)
  map.on('click', event => {
    if (props.selectingLocation) emit('pickLocation', event.latlng.lat, event.latlng.lng)
  })
  markers = L.layerGroup().addTo(map)
  updateView()
  updateMarkers()
})
watch(() => [props.location, props.radius], updateView)
watch(() => [props.location, props.mobility, props.radius], updateMarkers)
onUnmounted(() => map?.remove())
</script>

<template>
  <section id="umgebung" class="map-section">
    <div class="section-heading map-heading">
      <div>
        <div class="eyebrow"><span class="eyebrow-line"></span> UNTERWEGS IM VEEDEL</div>
        <h2>Deine Umgebung<span class="red-dot">.</span></h2>
        <p>Mobil bleiben, ganz in deiner Nähe.</p>
      </div>
      <div class="map-actions">
        <label class="radius-control"><SlidersHorizontal :size="16" /> Umkreis
          <select :value="radius" aria-label="Umkreis auswählen" @change="emit('update:radius', Number(($event.target as HTMLSelectElement).value))">
            <option :value="500">500 m</option>
            <option :value="1000">1 km</option>
            <option :value="2000">2 km</option>
            <option :value="5000">5 km</option>
          </select>
        </label>
        <button class="icon-button refresh-button" type="button" aria-label="Fahrzeuge aktualisieren" :disabled="!location || loading" @click="emit('refresh')">
          <RefreshCw :size="17" :class="{ spinning: loading }" />
        </button>
      </div>
    </div>
    <div class="map-card">
      <div class="map-wrap" :class="{ 'map-selecting': selectingLocation }">
        <div ref="mapElement" class="map" aria-label="Karte mit Sharing-Angeboten" />
        <div v-if="selectingLocation" class="map-select-notice">
          <div>{{ locationError || 'Tippe auf deinen Standort in Köln.' }}</div>
          <button type="button" @click="emit('cancelLocation')">Abbrechen</button>
        </div>
        <div v-else-if="!location" class="map-overlay"><Navigation :size="20" /><span>Wähle einen Standort, um Angebote in deiner Nähe zu sehen.</span></div>
        <div class="map-legend"><span><i class="legend-bike"></i> Fahrrad</span><span><i class="legend-scooter"></i> E-Scooter</span></div>
      </div>
      <div class="map-summary">
        <div class="summary-title"><div><h3>In deiner Nähe</h3><p>Innerhalb von {{ formatDistance(radius) }} Luftlinie</p></div><span v-if="mobility?.providers.some(provider => provider.available)" class="live-badge"><span></span> ECHTDATEN</span></div>
        <div v-if="!location" class="empty-map-text">Dein Veedel wartet auf dich.</div>
        <div v-else-if="loading" class="empty-map-text">Angebote werden geladen …</div>
        <div v-else-if="error" class="error-text">{{ error }}</div>
        <template v-else-if="mobility">
          <div class="mobility-row"><div class="mobility-icon bike-icon"><Bike :size="19" /></div><div><strong>Fahrräder</strong><small>Zum Losradeln</small></div><b>{{ mobility.providers.some(provider => provider.available && ['KVB-Rad', 'Call a Bike', 'Lime'].includes(provider.name)) ? mobility.vehicles.filter(item => item.type === 'bike').length : '–' }}</b></div>
          <div class="mobility-row"><div class="mobility-icon scooter-icon"><Navigation :size="19" /></div><div><strong>E-Scooter</strong><small>Für kurze Wege</small></div><b>{{ mobility.providers.some(provider => provider.available && ['Dott', 'Voi', 'Bolt', 'Ryde', 'Lime'].includes(provider.name)) ? mobility.vehicles.filter(item => item.type === 'scooter').length : '–' }}</b></div>
          <div class="mobility-row"><div class="mobility-icon car-icon"><CarFront :size="19" /></div><div><strong>Carsharing</strong><small>Datenquelle noch nicht verfügbar</small></div><b>–</b></div>
          <div v-if="mobility.vehicles.length" class="nearby-list">
            <span>NÄCHSTE ANGEBOTE</span>
            <div v-for="(vehicle, index) in mobility.vehicles.slice(0, 5)" :key="index">
              <span>{{ vehicle.provider }} · {{ vehicle.type === 'bike' ? 'Fahrrad' : 'E-Scooter' }}</span><strong>{{ formatDistance(vehicle.distance) }}</strong>
            </div>
          </div>
          <p class="provider-note">Aktive Quellen: {{ mobility.providers.filter(provider => provider.available).map(provider => provider.name).join(', ') || 'keine' }}.
            <span v-if="mobility.providers.some(provider => !provider.available)"> Nicht verfügbar: {{ mobility.providers.filter(provider => !provider.available).map(provider => provider.name).join(', ') }}.</span>
            Weitere Anbieter sind nicht enthalten. <span v-if="oldestUpdate">Ältester Datenstand: {{ oldestUpdate }} Uhr.</span> Verfügbarkeit kann sich ändern; bitte aktualisiere die Daten vor der Nutzung.
          </p>
        </template>
      </div>
    </div>
  </section>
</template>
