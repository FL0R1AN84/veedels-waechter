<script setup lang="ts">
import { ArrowUpRight, Bike, CarFront, Info, Navigation, RefreshCw, SlidersHorizontal } from '@lucide/vue';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import MobilityMap from './MobilityMap.vue';
import type { DataSourceFailureReason, Location, Mobility, MobilityRadius, MobilityType } from '../types';
import { formatDistance } from '../utils/location';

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
  embedded?: boolean;
}>();
const emit = defineEmits<{
  'update:radius': [value: MobilityRadius];
  'update:selectedTypes': [value: MobilityType[]];
  'update:excludedProviders': [value: string[]];
  refresh: [];
  pickLocation: [lat: number, lon: number];
  cancelLocation: [];
}>();
const openSource = ref<MobilityType | null>(null);
const selectedRadius = computed({
  get: () => props.radius,
  set: (radius: MobilityRadius) => emit('update:radius', radius),
});
const selectedTypes = computed({
  get: () => props.selectedTypes,
  set: (types: MobilityType[]) => emit('update:selectedTypes', types),
});
const filteredVehicles = computed(() =>
  (props.mobility?.vehicles ?? []).filter(
    (vehicle) =>
      vehicle.distance <= props.radius &&
      selectedTypes.value.includes(vehicle.type) &&
      !props.excludedProviders.includes(vehicle.provider)
  )
);
const filteredStations = computed(() =>
  (props.mobility?.stations ?? []).filter(
    (station) =>
      station.distance <= props.radius &&
      selectedTypes.value.includes('car') &&
      !props.excludedProviders.includes(station.provider)
  )
);
const cambioProvider = computed(() =>
  props.mobility?.providers.find((provider) => provider.name === 'cambio' && provider.available)
);
const statusClock = ref(Date.now());
let statusExpiryTimer: ReturnType<typeof setTimeout> | undefined;
const cambioStatusExpired = computed(() => {
  const updated = cambioProvider.value?.statusUpdated;
  const timestamp = updated ? Date.parse(updated) : NaN;
  return Number.isFinite(timestamp) && statusClock.value - timestamp > 3600000;
});
const cambioStatusIncomplete = computed(
  () =>
    !!cambioProvider.value &&
    (cambioProvider.value.statusAvailable === false ||
      cambioStatusExpired.value ||
      (props.mobility?.stations ?? []).some((station) => station.provider === 'cambio' && station.count === null))
);
const cambioStatusPartial = computed(
  () =>
    cambioStatusIncomplete.value &&
    !cambioStatusExpired.value &&
    (props.mobility?.stations ?? []).some((station) => station.provider === 'cambio' && station.count !== null)
);
function scheduleStatusExpiry() {
  clearTimeout(statusExpiryTimer);
  statusClock.value = Date.now();
  const updated = cambioProvider.value?.statusUpdated;
  const timestamp = updated ? Date.parse(updated) : NaN;
  const delay = timestamp + 3600001 - statusClock.value;
  if (Number.isFinite(delay) && delay > 0) {
    statusExpiryTimer = setTimeout(scheduleStatusExpiry, Math.min(delay, 2147483647));
  }
}
watch(() => cambioProvider.value?.statusUpdated, scheduleStatusExpiry, { immediate: true });
function stationLabel(station: NonNullable<Mobility['stations']>[number]) {
  const availability =
    station.count === null || (station.provider === 'cambio' && cambioStatusExpired.value)
      ? 'Verfügbarkeit unbekannt'
      : `${station.count} ${station.count === 1 ? 'Auto' : 'Autos'}`;
  return `${station.provider} · ${station.name} · ${availability}`;
}
const nearbyOffers = computed(() =>
  [
    ...filteredVehicles.value.map((vehicle) => ({
      distance: vehicle.distance,
      label: `${vehicle.provider}${providerIsStale(vehicle.provider) ? ' (veraltete Daten)' : ''} · ${
        vehicle.type === 'bike' ? 'Fahrrad' : 'E-Scooter'
      }`,
    })),
    ...filteredStations.value.map((station) => ({
      distance: station.distance,
      label: stationLabel(station),
    })),
  ]
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 5)
);
const typeProviders: Record<'bike' | 'scooter' | 'car', string[]> = {
  bike: ['KVB-Rad', 'Call a Bike'],
  scooter: ['Dott', 'Voi', 'Bolt'],
  car: ['cambio', 'Flinkster'],
};
const visibleProviders = computed(() =>
  (props.mobility?.providers ?? []).filter((provider) =>
    selectedTypes.value.some((type) => typeProviders[type].includes(provider.name))
  )
);
const staleVehicleProviders = computed(() =>
  (props.mobility?.providers ?? []).filter((provider) => provider.stale).map((provider) => provider.name)
);
function providerIsStale(name: string) {
  return props.mobility?.providers.some((provider) => provider.name === name && provider.stale) ?? false;
}
const failureReasonLabels: Record<DataSourceFailureReason, string> = {
  not_configured: 'nicht konfiguriert',
  not_provided: 'keine Echtzeitdaten',
  upstream_unavailable: 'Datenquelle momentan nicht erreichbar (möglicher Ausfall)',
  upstream_server_error: 'Datenquelle meldet einen Serverfehler (möglicher Ausfall)',
  upstream_rate_limited: 'Datenquelle begrenzt derzeit Anfragen (HTTP 429)',
  authentication_failed: 'Authentifizierung an der Datenquelle fehlgeschlagen',
  upstream_http_error: 'Datenquelle hat die Anfrage mit einem HTTP-Fehler abgelehnt',
  invalid_response: 'Datenquelle hat ungültige oder unvollständige Daten geliefert',
  invalid_timestamp: 'Zeitstempel fehlt oder ist ungültig',
  future_timestamp: 'Zeitstempel liegt in der Zukunft',
  feed_missing: 'benötigter Datenfeed fehlt',
  partial_status: 'Echtzeitdaten unvollständig',
  stale_data: 'veraltete Daten',
  server_configuration: 'Serverkonfiguration unvollständig',
  server_storage_error: 'Server kann temporäre Daten nicht speichern',
  service_error: 'Fehler bei der Verarbeitung der Daten',
};
const stationStatusReasonLabels: Partial<Record<DataSourceFailureReason, string>> = {
  upstream_unavailable: 'Echtzeitstatus-Quelle momentan nicht erreichbar (möglicher Ausfall)',
  upstream_server_error: 'Echtzeitstatus-Quelle meldet einen Serverfehler',
  upstream_rate_limited: 'Echtzeitstatus-Quelle begrenzt derzeit Anfragen (HTTP 429)',
  authentication_failed: 'Authentifizierung für Echtzeitdaten fehlgeschlagen',
  upstream_http_error: 'Echtzeitstatus-Quelle meldet einen HTTP-Fehler',
};
function stationStatusReasonLabel(reason: DataSourceFailureReason) {
  return stationStatusReasonLabels[reason] ?? failureReasonLabels[reason];
}
function statusTimestamp(timestamp: string | null | undefined) {
  const parsed = timestamp ? Date.parse(timestamp) : NaN;
  return Number.isFinite(parsed) ? ` · Stand: ${formatUpdated(parsed)} Uhr` : '';
}
function providerStatusLabel(provider: Mobility['providers'][number]) {
  if (!provider.available) {
    const reason = provider.reason ? failureReasonLabels[provider.reason] : 'Ursache unbekannt';
    return ` (nicht verfügbar: ${reason})`;
  }
  if (provider.stale) return ` (veraltete Daten${statusTimestamp(provider.updated)})`;
  if (provider.name === 'cambio' && cambioStatusIncomplete.value) {
    const reason = provider.statusReason
      ? stationStatusReasonLabel(provider.statusReason)
      : failureReasonLabels[cambioStatusPartial.value ? 'partial_status' : 'not_provided'];
    return ` (${reason}${statusTimestamp(provider.statusUpdated)})`;
  }
  if (provider.name === 'Flinkster') return ' (keine Echtzeitdaten)';
  return '';
}
const selectedCarProviders = computed(() =>
  (props.mobility?.providers ?? []).filter(
    (provider) => typeProviders.car.includes(provider.name) && !props.excludedProviders.includes(provider.name)
  )
);
const carProviderLabel = computed(() => selectedCarProviders.value.map((provider) => provider.name).join(', '));
const carStationsOnly = computed(() => {
  const available = selectedCarProviders.value.filter((provider) => provider.available);
  return (
    available.length > 0 &&
    available.every(
      (provider) =>
        provider.name === 'Flinkster' ||
        (provider.name === 'cambio' && cambioStatusIncomplete.value && !cambioStatusPartial.value)
    )
  );
});
function vehicleCount(type: 'bike' | 'scooter' | 'car') {
  const allProviders = (props.mobility?.providers ?? []).filter((provider) =>
    typeProviders[type].includes(provider.name)
  );
  const providers = allProviders.filter((provider) => !props.excludedProviders.includes(provider.name));
  return !allProviders.length ||
    (providers.length && !providers.some((provider) => provider.available)) ||
    (type === 'car' &&
      (providers.some(
        (provider) =>
          provider.available &&
          (provider.statusAvailable === false || (provider.name === 'cambio' && cambioStatusExpired.value))
      ) ||
        filteredStations.value.some((station) => station.count === null)))
    ? '–'
    : type === 'car'
      ? filteredStations.value.reduce((sum, station) => sum + (station.count ?? 0), 0)
      : filteredVehicles.value.filter((vehicle) => vehicle.type === type).length;
}
function setProviderSelected(name: string, selected: boolean) {
  emit(
    'update:excludedProviders',
    selected ? props.excludedProviders.filter((provider) => provider !== name) : [...props.excludedProviders, name]
  );
}
function onPickLocation(lat: number, lon: number) {
  emit('pickLocation', lat, lon);
}
function formatUpdated(timestamp: number) {
  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Berlin',
  }).format(new Date(timestamp));
}
const cambioStatusWarning = computed(() => {
  if (!selectedTypes.value.includes('car') || props.excludedProviders.includes('cambio')) return '';
  const provider = cambioProvider.value;
  if (!provider || !cambioStatusIncomplete.value) return '';
  const parsed = provider.statusUpdated ? Date.parse(provider.statusUpdated) : NaN;
  const updated = Number.isFinite(parsed) ? ` (Stand: ${formatUpdated(parsed)} Uhr)` : '';
  const statusDescription =
    provider.statusReason === 'stale_data'
      ? `es liegen veraltete Daten vor${updated}`
      : `${provider.statusReason ? stationStatusReasonLabel(provider.statusReason) : 'keine Echtzeitdaten'}${updated}`;
  return cambioStatusPartial.value
    ? `Für cambio liegen nicht für alle Stationen aktuelle Verfügbarkeitsdaten vor${updated}. Stationen können verändert oder geschlossen sein.`
    : `cambio-Stationen sind verfügbar, aber ${statusDescription}. Es werden nur Stationen ohne Verfügbarkeitszahlen angezeigt; sie können verändert oder geschlossen sein.`;
});
onMounted(() => {
  document.addEventListener('visibilitychange', scheduleStatusExpiry);
});
onUnmounted(() => {
  clearTimeout(statusExpiryTimer);
  document.removeEventListener('visibilitychange', scheduleStatusExpiry);
});
</script>

<template>
  <section :id="embedded ? undefined : 'umgebung'" :class="{ 'map-section': !embedded }">
    <div class="section-heading map-heading">
      <div>
        <div class="eyebrow"><span class="eyebrow-line"></span> UNTERWEGS IM VEEDEL</div>
        <h2>Deine Umgebung<span class="red-dot">.</span></h2>
        <p>Mobil bleiben, ganz in deiner Nähe.</p>
      </div>
      <div class="map-actions">
        <label class="radius-control"
          ><SlidersHorizontal :size="16" /> Umkreis
          <select v-model="selectedRadius" aria-label="Umkreis auswählen">
            <option :value="500">500 m</option>
            <option :value="750">750 m</option>
            <option :value="1000">1.000 m</option>
          </select>
        </label>
        <button
          class="icon-button refresh-button"
          type="button"
          aria-label="Fahrzeuge aktualisieren"
          :disabled="!location || loading"
          @click="emit('refresh')"
        >
          <RefreshCw :size="17" :class="{ spinning: loading }" />
        </button>
      </div>
    </div>
    <div class="map-card">
      <MobilityMap
        :location="location"
        :vehicles="filteredVehicles"
        :stations="filteredStations"
        :station-label="stationLabel"
        :selecting-location="selectingLocation"
        :location-error="locationError"
        :radius="radius"
        :selected-types="selectedTypes"
        :status-expired="cambioStatusExpired"
        :stale-providers="staleVehicleProviders"
        @pick-location="onPickLocation"
        @cancel-location="emit('cancelLocation')"
      />
      <div class="map-summary">
        <div class="summary-title">
          <div>
            <h3>In deiner Nähe</h3>
            <p>Innerhalb von {{ formatDistance(radius) }} Luftlinie</p>
          </div>
          <span
            v-if="
              mobility?.providers.some(
                (provider) => provider.available && !provider.stale && !typeProviders.car.includes(provider.name)
              )
            "
            class="live-badge"
            ><span></span> ECHTDATEN</span
          >
        </div>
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
              <input
                type="checkbox"
                :checked="!excludedProviders.includes(provider.name)"
                @change="setProviderSelected(provider.name, ($event.target as HTMLInputElement).checked)"
              />
              {{ provider.name }}{{ providerStatusLabel(provider) }}
            </label>
          </fieldset>
        </div>
        <div v-if="!location" class="empty-map-text">Dein Veedel wartet auf dich.</div>
        <div v-else-if="loading" class="empty-map-text">Angebote werden geladen …</div>
        <div v-else-if="error" class="error-text">{{ error }}</div>
        <template v-else-if="mobility">
          <div v-if="selectedTypes.includes('bike')">
            <div class="mobility-row">
              <div class="mobility-icon bike-icon"><Bike :size="19" /></div>
              <div>
                <div class="mobility-heading">
                  <strong>Fahrräder</strong
                  ><button
                    class="source-info-button"
                    type="button"
                    aria-label="Datenquellen für Fahrräder"
                    aria-controls="bike-sources"
                    :aria-expanded="openSource === 'bike'"
                    @click="openSource = openSource === 'bike' ? null : 'bike'"
                  >
                    <Info :size="15" />
                  </button>
                </div>
                <small>Zum Losradeln</small>
              </div>
              <b>{{ vehicleCount('bike') }}</b>
            </div>
            <div v-show="openSource === 'bike'" id="bike-sources" class="mobility-source-info">
              <p>Fahrraddaten von:</p>
              <ul>
                <li>
                  <a
                    href="https://gbfs.nextbike.net/maps/gbfs/v2/nextbike_kg/de/free_bike_status.json"
                    target="_blank"
                    rel="noopener noreferrer"
                    >KVB-Rad (nextbike) <ArrowUpRight :size="11" class="external-link-icon"
                  /></a>
                </li>
                <li>
                  <a
                    href="https://api.mobidata-bw.de/sharing/gbfs/v3/callabike/vehicle_status"
                    target="_blank"
                    rel="noopener noreferrer"
                    >Call a Bike (MobiData BW) <ArrowUpRight :size="11" class="external-link-icon"
                  /></a>
                </li>
              </ul>
            </div>
          </div>
          <div v-if="selectedTypes.includes('scooter')">
            <div class="mobility-row">
              <div class="mobility-icon scooter-icon"><Navigation :size="19" /></div>
              <div>
                <div class="mobility-heading">
                  <strong>E-Scooter</strong
                  ><button
                    class="source-info-button"
                    type="button"
                    aria-label="Datenquellen für E-Scooter"
                    aria-controls="scooter-sources"
                    :aria-expanded="openSource === 'scooter'"
                    @click="openSource = openSource === 'scooter' ? null : 'scooter'"
                  >
                    <Info :size="15" />
                  </button>
                </div>
                <small>Für kurze Wege</small>
              </div>
              <b>{{ vehicleCount('scooter') }}</b>
            </div>
            <div v-show="openSource === 'scooter'" id="scooter-sources" class="mobility-source-info">
              <p>E-Scooter-Daten von:</p>
              <ul>
                <li>
                  <a
                    href="https://gbfs.api.ridedott.com/public/v2/cologne/free_bike_status.json"
                    target="_blank"
                    rel="noopener noreferrer"
                    >Dott <ArrowUpRight :size="11" class="external-link-icon"
                  /></a>
                </li>
                <li>
                  <a href="https://www.mobilitaetsdaten.nrw/dataset/voi-koeln" target="_blank" rel="noopener noreferrer"
                    >Voi (MOBIDROM) <ArrowUpRight :size="11" class="external-link-icon"
                  /></a>
                </li>
                <li>
                  <a
                    href="https://www.mobilitaetsdaten.nrw/dataset/bolt-koeln-bonn"
                    target="_blank"
                    rel="noopener noreferrer"
                    >Bolt (MOBIDROM<span v-if="providerIsStale('Bolt')">, veraltete Daten</span>)
                    <ArrowUpRight :size="11" class="external-link-icon"
                  /></a>
                </li>
              </ul>
            </div>
          </div>
          <div v-if="selectedTypes.includes('car')">
            <div class="mobility-row">
              <div class="mobility-icon car-icon"><CarFront :size="19" /></div>
              <div>
                <div class="mobility-heading">
                  <strong>Carsharing</strong
                  ><button
                    class="source-info-button"
                    type="button"
                    aria-label="Datenquellen für Carsharing"
                    aria-controls="car-sources"
                    :aria-expanded="openSource === 'car'"
                    @click="openSource = openSource === 'car' ? null : 'car'"
                  >
                    <Info :size="15" />
                  </button>
                </div>
                <small
                  ><template v-if="carProviderLabel">{{ carProviderLabel }} · </template>Buchbarkeit prüfen<span
                    v-if="carStationsOnly"
                  >
                    (nur Stationsanzeige)</span
                  ></small
                >
              </div>
              <b>{{ vehicleCount('car') }}</b>
            </div>
            <div v-show="openSource === 'car'" id="car-sources" class="mobility-source-info">
              <p>
                Carsharing Daten von:
                <a
                  href="https://www.mobilitaetsdaten.nrw/dataset/cambio-rheinland"
                  target="_blank"
                  rel="noopener noreferrer"
                  >cambio (MOBIDROM) <ArrowUpRight :size="11" class="external-link-icon" /></a
                >,
                <a href="https://mobidata-bw.de/dataset/carsharing" target="_blank" rel="noopener noreferrer"
                  >Flinkster (MobiData BW) <ArrowUpRight :size="11" class="external-link-icon" /></a
                >. Weitere Carsharing-Anbieter sind derzeit nicht verfügbar.
              </p>
              <p>
                Flinkster: MobiData BW führt die Daten als nicht dynamisch. Daher werden nur Stationen ohne
                Fahrzeugzahlen angezeigt; Stationen können verändert oder geschlossen sein.
              </p>
              <p v-if="cambioStatusWarning">{{ cambioStatusWarning }}</p>
              <p v-else-if="cambioStatusIncomplete && cambioStatusPartial">
                Für cambio liegen nicht für alle Stationen aktuelle Verfügbarkeitsdaten vor.
              </p>
              <p v-else-if="cambioStatusIncomplete">
                Für cambio liegen derzeit keine Echtzeitdaten vor. Es werden nur Stationen angezeigt.
              </p>
              <p v-else-if="cambioProvider && cambioProvider.statusAvailable === true">
                Die Verfügbarkeit kann sich ändern; bitte die Buchbarkeit prüfen.
              </p>
              <p v-else>Aktuelle cambio-Verfügbarkeitsdaten sind nicht abrufbar.</p>
              <p>
                Flinkster-Daten: MobiData BW.
                <template v-if="!excludedProviders.includes('cambio') && cambioProvider">
                  cambio: cambio Mobilitätsservice GmbH &amp; Co. KG; Rechteinhaber: cambio Rheinland – STATTAUTO Köln
                  Gesellschaft für Car Sharing mbH – Lizenznehmer der cambio-Gruppe.
                </template>
                Lizenz:
                <a href="https://www.govdata.de/dl-de/by-2-0" target="_blank" rel="noopener noreferrer"
                  >dl-de/by-2-0 <ArrowUpRight :size="11" class="external-link-icon" /></a
                >. Daten gefiltert und aufbereitet.
              </p>
            </div>
          </div>
          <div v-if="nearbyOffers.length" class="nearby-list">
            <span>NÄCHSTE ANGEBOTE</span>
            <div v-for="(offer, index) in nearbyOffers" :key="index">
              <span>{{ offer.label }}</span
              ><strong>{{ formatDistance(offer.distance) }}</strong>
            </div>
          </div>
        </template>
      </div>
    </div>
  </section>
</template>
