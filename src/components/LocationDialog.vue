<script setup lang="ts">
import { ArrowRight, LoaderCircle, LocateFixed, MapPin, Search, Trash2, X } from '@lucide/vue';
import type { Location, Street } from '../types';
import { locationDisplayLabel, wasteStreetDisplayLabel } from '../utils/location';

defineProps<{
  open: boolean;
  location: Location | null;
  wasteStreet: Street | null;
  hasDifferentWasteAddress: boolean;
  query: string;
  loading: boolean;
  error: string;
  results: Location[];
  hasSavedAddress: boolean;
}>();

const emit = defineEmits<{
  close: [];
  updateQuery: [query: string];
  search: [];
  locate: [];
  selectOnMap: [];
  selectLocation: [location: Location];
  clearLocation: [];
}>();
</script>

<template>
  <div v-if="open" class="modal-backdrop" @click.self="emit('close')" @keydown.esc="emit('close')">
    <section class="location-modal" role="dialog" aria-modal="true" aria-labelledby="location-title">
      <button class="icon-button modal-close" type="button" aria-label="Schließen" @click="emit('close')">
        <X :size="20" />
      </button>
      <span class="modal-icon"><MapPin :size="23" /></span>
      <div class="eyebrow"><span class="eyebrow-line"></span> DEIN VEEDEL</div>
      <h2 id="location-title">Wo bist du zu Hause<span class="red-dot">?</span></h2>
      <p>
        Gib deine Adresse ein oder verwende deinen aktuellen Standort. Dein ausgewählter Standort wird nur in diesem
        Browser gespeichert.
      </p>
      <div v-if="location" class="saved-addresses">
        <strong>Deine aktuelle Auswahl</strong>
        <dl>
          <div>
            <dt>Standort</dt>
            <dd>{{ locationDisplayLabel(location) }}</dd>
          </div>
          <div v-if="wasteStreet && hasDifferentWasteAddress">
            <dt>Abfuhradresse</dt>
            <dd>{{ wasteStreetDisplayLabel(wasteStreet) }}</dd>
          </div>
        </dl>
      </div>
      <form class="location-search" @submit.prevent="emit('search')">
        <label class="sr-only" for="location-query">Adresse in Köln</label>
        <Search :size="19" />
        <input
          id="location-query"
          :value="query"
          autofocus
          placeholder="Straße und Hausnummer"
          autocomplete="street-address"
          @input="emit('updateQuery', ($event.target as HTMLInputElement).value)"
        />
        <button class="small-button" type="submit" :disabled="loading">Suchen</button>
      </form>
      <button class="locate-button" type="button" :disabled="loading" @click="emit('locate')">
        <LocateFixed :size="18" /> Aktuellen Standort verwenden <ArrowRight :size="16" />
      </button>
      <button class="locate-button map-location-button" type="button" @click="emit('selectOnMap')">
        <MapPin :size="18" /> Standort auf der Karte wählen <ArrowRight :size="16" />
      </button>
      <div role="status" aria-live="polite">
        <div v-if="loading" class="location-loading">
          <LoaderCircle :size="21" class="spinning" aria-hidden="true" />
          <div>
            <strong>Standort wird gesucht …</strong>
            <span>Das kann einen Moment dauern.</span>
          </div>
        </div>
      </div>
      <p v-if="error" class="modal-feedback">{{ error }}</p>
      <div v-if="results.length" class="search-results">
        <span>BITTE STANDORT BESTÄTIGEN</span>
        <button
          v-for="(result, index) in results"
          :key="index"
          type="button"
          @click="emit('selectLocation', result)"
        >
          <MapPin :size="15" /> {{ locationDisplayLabel(result) }} <ArrowRight :size="15" />
        </button>
      </div>
      <button v-if="hasSavedAddress" class="clear-location" type="button" @click="emit('clearLocation')">
        <Trash2 :size="17" aria-hidden="true" />
        Gespeicherten Standort und Abfuhradresse entfernen
      </button>
      <p class="privacy-note">
        Zur Suche werden Adresse bzw. Koordinaten an Photon übertragen. Es werden nur Standorte in Köln unterstützt.
      </p>
    </section>
  </div>
</template>
