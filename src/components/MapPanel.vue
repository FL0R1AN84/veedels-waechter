<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ArrowUpRight, Bike, CarFront, Navigation, RefreshCw, SlidersHorizontal } from '@lucide/vue'
import L from 'leaflet'
import type { Location, Mobility, MobilityRadius, MobilityType } from '../types'
import { formatDistance } from '../utils'

const props = defineProps<{
  location: Location | null
  mobility: Mobility | null
  loading: boolean
  error: string
  radius: MobilityRadius
  selectedTypes: MobilityType[]
  excludedProviders: string[]
  selectingLocation: boolean
  locationError: string
}>()
const emit = defineEmits<{
  'update:radius': [value: MobilityRadius]
  'update:selectedTypes': [value: MobilityType[]]
  'update:excludedProviders': [value: string[]]
  refresh: []
  pickLocation: [lat: number, lon: number]
  cancelLocation: []
}>()
const mapElement = ref<HTMLElement | null>(null)
const selectedRadius = computed({
  get: () => props.radius,
  set: (radius: MobilityRadius) => emit('update:radius', radius),
})
const selectedTypes = computed({
  get: () => props.selectedTypes,
  set: (types: MobilityType[]) => emit('update:selectedTypes', types),
})
const filteredVehicles = computed(() => (props.mobility?.vehicles ?? []).filter(vehicle =>
  vehicle.distance <= props.radius && selectedTypes.value.includes(vehicle.type) && !props.excludedProviders.includes(vehicle.provider),
))
const filteredStations = computed(() => (props.mobility?.stations ?? []).filter(station =>
  station.distance <= props.radius && selectedTypes.value.includes('car') && !props.excludedProviders.includes(station.provider),
))
const nearbyOffers = computed(() => [
  ...filteredVehicles.value.map(vehicle => ({
    distance: vehicle.distance,
    label: `${vehicle.provider} · ${vehicle.type === 'bike' ? 'Fahrrad' : 'E-Scooter'}`,
  })),
  ...filteredStations.value.map(station => ({
    distance: station.distance,
    label: `${station.provider} · ${station.name} · ${station.count} ${station.count === 1 ? 'Auto' : 'Autos'}`,
  })),
].sort((a, b) => a.distance - b.distance).slice(0, 5))
const typeProviders: Record<'bike' | 'scooter' | 'car', string[]> = {
  bike: ['KVB-Rad', 'Call a Bike'],
  scooter: ['Dott', 'Voi', 'Bolt'],
  car: ['cambio'],
}
const visibleProviders = computed(() => (props.mobility?.providers ?? []).filter(provider =>
  selectedTypes.value.some(type => typeProviders[type].includes(provider.name)),
))
function vehicleCount(type: 'bike' | 'scooter' | 'car') {
  const allProviders = (props.mobility?.providers ?? []).filter(provider => typeProviders[type].includes(provider.name))
  const providers = allProviders.filter(provider => !props.excludedProviders.includes(provider.name))
  return !allProviders.length || (providers.length && !providers.some(provider => provider.available))
    ? '–'
    : type === 'car'
      ? filteredStations.value.reduce((sum, station) => sum + station.count, 0)
      : filteredVehicles.value.filter(vehicle => vehicle.type === type).length
}
function setProviderSelected(name: string, selected: boolean) {
  emit('update:excludedProviders', selected
    ? props.excludedProviders.filter(provider => provider !== name)
    : [...props.excludedProviders, name])
}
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
let resizeObserver: ResizeObserver | null = null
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
  for (const vehicle of filteredVehicles.value) {
    const key = `${vehicle.provider}:${vehicle.type}:${vehicle.lat}:${vehicle.lon}`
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
  for (const station of filteredStations.value) {
    const marker = L.circleMarker([station.lat, station.lon], {
      radius: 8, color: '#ffffff', weight: 2, fillColor: '#596b98', fillOpacity: 1,
    })
    const popup = document.createElement('span')
    popup.textContent = `${station.provider} · ${station.name} · ${station.count} ${station.count === 1 ? 'Auto' : 'Autos'}`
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
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => map?.invalidateSize({ animate: false, debounceMoveend: true }))
    resizeObserver.observe(mapElement.value)
  }
})
watch([() => props.location, () => props.radius], updateView)
watch([() => props.location, filteredVehicles, filteredStations], updateMarkers)
onUnmounted(() => {
  resizeObserver?.disconnect()
  map?.remove()
})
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
          <select v-model="selectedRadius" aria-label="Umkreis auswählen">
            <option :value="500">500 m</option>
            <option :value="750">750 m</option>
            <option :value="1000">1.000 m</option>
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
        <div v-if="selectedTypes.length" class="map-legend"><span v-if="selectedTypes.includes('bike')"><i class="legend-bike"></i> Fahrrad</span><span v-if="selectedTypes.includes('scooter')"><i class="legend-scooter"></i> E-Scooter</span><span v-if="selectedTypes.includes('car')"><i class="legend-car"></i> Carsharing</span></div>
      </div>
      <div class="map-summary">
        <div class="summary-title"><div><h3>In deiner Nähe</h3><p>Innerhalb von {{ formatDistance(radius) }} Luftlinie</p></div><span v-if="mobility?.providers.some(provider => provider.available && provider.name !== 'cambio')" class="live-badge"><span></span> ECHTDATEN</span></div>
        <div class="mobility-filters">
          <fieldset>
            <legend>Fahrzeugart</legend>
            <label><input v-model="selectedTypes" type="checkbox" value="bike" /> Fahrräder</label>
            <label><input v-model="selectedTypes" type="checkbox" value="scooter" /> E-Scooter</label>
            <label><input v-model="selectedTypes" type="checkbox" value="car" /> Carsharing</label>
          </fieldset>
          <fieldset v-if="visibleProviders.length">
            <legend>Anbieter</legend>
            <label v-for="provider in visibleProviders" :key="provider.name">
              <input type="checkbox" :checked="!excludedProviders.includes(provider.name)" @change="setProviderSelected(provider.name, ($event.target as HTMLInputElement).checked)" />
              {{ provider.name }}<span v-if="!provider.available"> (nicht verfügbar)</span>
            </label>
          </fieldset>
        </div>
        <div v-if="!location" class="empty-map-text">Dein Veedel wartet auf dich.</div>
        <div v-else-if="loading" class="empty-map-text">Angebote werden geladen …</div>
        <div v-else-if="error" class="error-text">{{ error }}</div>
        <template v-else-if="mobility">
          <div v-if="selectedTypes.includes('bike')" class="mobility-row"><div class="mobility-icon bike-icon"><Bike :size="19" /></div><div><strong>Fahrräder</strong><small>Zum Losradeln</small></div><b>{{ vehicleCount('bike') }}</b></div>
          <div v-if="selectedTypes.includes('scooter')" class="mobility-row"><div class="mobility-icon scooter-icon"><Navigation :size="19" /></div><div><strong>E-Scooter</strong><small>Für kurze Wege</small></div><b>{{ vehicleCount('scooter') }}</b></div>
          <div v-if="selectedTypes.includes('car')" class="mobility-row"><div class="mobility-icon car-icon"><CarFront :size="19" /></div><div><strong>Carsharing</strong><small>cambio · Buchbarkeit prüfen</small></div><b>{{ vehicleCount('car') }}</b></div>
          <div v-if="nearbyOffers.length" class="nearby-list">
            <span>NÄCHSTE ANGEBOTE</span>
            <div v-for="(offer, index) in nearbyOffers" :key="index">
              <span>{{ offer.label }}</span><strong>{{ formatDistance(offer.distance) }}</strong>
            </div>
          </div>
          <p class="provider-note">
            Datenquellen: <a href="https://www.mobilitaetsdaten.nrw/" target="_blank" rel="noopener noreferrer">MOBIDROM <ArrowUpRight :size="11" class="external-link-icon" /></a> und weitere ·
            <span v-if="oldestUpdate">Ältester Datenstand: {{ oldestUpdate }} Uhr</span><span v-else>Datenstand nicht verfügbar</span>.
            <span v-if="selectedTypes.includes('car') && !excludedProviders.includes('cambio') && mobility.providers.some(provider => provider.name === 'cambio' && provider.available)">
              <a href="https://www.mobilitaetsdaten.nrw/dataset/cambio-rheinland" target="_blank" rel="noopener noreferrer">cambio Rheinland <ArrowUpRight :size="11" class="external-link-icon" /></a>:
              cambio Mobilitätsservice GmbH &amp; Co. KG; Rechteinhaber: cambio Rheinland – STATTAUTO Köln Gesellschaft für Car Sharing mbH – Lizenznehmer der cambio-Gruppe.
              <a href="https://www.govdata.de/dl-de/by-2-0" target="_blank" rel="noopener noreferrer">dl-de/by-2-0 <ArrowUpRight :size="11" class="external-link-icon" /></a>. Daten gefiltert und aufbereitet.
            </span>
          </p>
        </template>
      </div>
    </div>
  </section>
</template>
