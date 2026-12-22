<script setup lang="ts">
import { Clock3, RefreshCw } from '@lucide/vue';
import { CircleAlert } from '@lucide/vue';
import type { Location, PoolHours, Street, WarningResponse, Weather, Water } from '../../types';
import PoolCard from './PoolCard.vue';
import WasteCard from './WasteCard.vue';
import WaterCard from './WaterCard.vue';
import WeatherCard from './WeatherCard.vue';

interface WasteForm {
  street: string
  number: string
  addition: string
}

interface WasteViewEvent {
  label: string
  color: string
  date: Date
}

defineProps<{
  today: string
  todayKey: string
  now: Date
  location: Location | null
  weather: Weather | null
  weatherError: string
  water: Water | null
  waterError: string
  pool: { name: string; slug: string; distance: number } | null
  poolHours: PoolHours | null
  poolError: string
  warnings: WarningResponse | null
  warningsError: string
  wasteStreet: Street | null
  wasteOpen: boolean
  wasteForm: WasteForm
  wasteResults: Street[]
  wasteLoading: boolean
  wasteError: string
  wasteMessage: string
  wasteNotice: string
  nextWaste: WasteViewEvent[]
  usesAutomaticWasteAddress: boolean
  overviewLoading: boolean
  overviewIncomplete: boolean
  overviewTime: string
  storageError: string
}>();

defineEmits<{
  refresh: []
  toggleWaste: []
  updateWasteForm: [form: WasteForm]
  searchWaste: []
  selectWasteStreet: [street: Street]
}>();
</script>

<template>
  <div id="ueberblick" class="content dashboard-overview">
    <div v-if="storageError" class="notice warning-notice"><CircleAlert :size="18" />{{ storageError }}</div>
    <div class="section-heading dashboard-heading">
      <div>
        <div class="eyebrow"><span class="eyebrow-line"></span> DEIN VEEDEL</div>
        <h2>Auf einen Blick<span class="red-dot">.</span></h2>
        <p>Alles rund um dein Veedel.</p>
      </div>
      <div class="dashboard-actions">
        <div class="today-chip">{{ today }}</div>
        <div
          class="today-chip overview-time"
          aria-live="polite"
          title="Zeitpunkt des Abrufs; einzelne Datenquellen können älter sein."
        >
          <Clock3 :size="14" aria-hidden="true" />
          <span class="sr-only">Datenstand: </span>{{
            overviewLoading
              ? 'wird aktualisiert …'
              : overviewIncomplete
                ? 'unvollständig'
                : overviewTime
                  ? `${overviewTime} Uhr`
                  : '–'
          }}
        </div>
        <button
          class="icon-button refresh-button"
          type="button"
          title="Übersicht aktualisieren"
          aria-label="Übersicht aktualisieren"
          :disabled="overviewLoading"
          @click="$emit('refresh')"
        >
          <RefreshCw :size="17" :class="{ spinning: overviewLoading }" />
        </button>
      </div>
    </div>
    <div class="dashboard-grid">
      <WeatherCard
        :weather="weather"
        :error="weatherError"
        :has-location="!!location"
        :today-key="todayKey"
        :now="now"
        :warnings="warnings"
        :warnings-error="warningsError"
        :location="location"
      />
      <WaterCard :water="water" :error="waterError" />
      <PoolCard :pool="pool" :hours="poolHours" :error="poolError" :today-key="todayKey" />
      <WasteCard
        :location="location"
        :waste-street="wasteStreet"
        :waste-open="wasteOpen"
        :waste-form="wasteForm"
        :waste-results="wasteResults"
        :waste-loading="wasteLoading"
        :waste-error="wasteError"
        :waste-message="wasteMessage"
        :waste-notice="wasteNotice"
        :next-waste="nextWaste"
        :uses-automatic-waste-address="usesAutomaticWasteAddress"
        @toggle-editor="$emit('toggleWaste')"
        @update-form="$emit('updateWasteForm', $event)"
        @search="$emit('searchWaste')"
        @select-street="$emit('selectWasteStreet', $event)"
      />
    </div>
  </div>
</template>
