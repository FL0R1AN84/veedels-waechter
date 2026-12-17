<script setup lang="ts">
import { ArrowUpRight, MapPin, Trash2 } from '@lucide/vue';
import type { Location, Street } from '../../types';
import { wasteStreetDisplayLabel } from '../../utils/location';

interface WasteForm {
  street: string;
  number: string;
  addition: string;
}

interface WasteEventView {
  label: string;
  color: string;
  date: Date;
}

const props = defineProps<{
  location: Location | null;
  wasteStreet: Street | null;
  wasteOpen: boolean;
  wasteForm: WasteForm;
  wasteResults: Street[];
  wasteLoading: boolean;
  wasteError: string;
  wasteMessage: string;
  wasteNotice: string;
  nextWaste: WasteEventView[];
  usesAutomaticWasteAddress: boolean;
}>();

const emit = defineEmits<{
  toggleEditor: [];
  updateForm: [form: WasteForm];
  search: [];
  selectStreet: [street: Street];
}>();

function updateForm(field: keyof WasteForm, value: string) {
  emit('updateForm', { ...props.wasteForm, [field]: value });
}

function formatDay(date: Date) {
  return new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' }).format(date);
}
</script>

<template>
  <article class="dashboard-card waste-card">
    <div class="card-top">
      <span class="card-icon waste-icon"><Trash2 :size="21" /></span>
      <h3 class="card-kicker">Müllabfuhr</h3>
    </div>
    <div v-if="location" class="waste-title">
      <button class="text-button" type="button" @click="emit('toggleEditor')">
        {{ wasteOpen ? 'Schließen' : 'Adresse ändern' }}
      </button>
    </div>
    <p v-if="wasteStreet && !wasteOpen" class="waste-address">
      <MapPin :size="13" /> {{ wasteStreetDisplayLabel(wasteStreet) }}
    </p>
    <p v-if="usesAutomaticWasteAddress" class="card-footnote">
      Für deinen Standort wird automatisch der Müllkalender von Marienhof 1 verwendet.
    </p>
    <form v-if="wasteOpen" class="waste-form" @submit.prevent="emit('search')">
      <label
        >Straße<input
          :value="wasteForm.street"
          required
          autocomplete="street-address"
          placeholder="Straße"
          @input="updateForm('street', ($event.target as HTMLInputElement).value)"
      /></label>
      <div class="form-pair">
        <label
          >Hausnummer<input
            :value="wasteForm.number"
            required
            placeholder="Nr."
            @input="updateForm('number', ($event.target as HTMLInputElement).value)"
        /></label>
        <label
          >Zusatz<input
            :value="wasteForm.addition"
            placeholder="z. B. a"
            @input="updateForm('addition', ($event.target as HTMLInputElement).value)"
        /></label>
      </div>
      <button class="small-button" type="submit" :disabled="wasteLoading">Adresse suchen</button>
    </form>
    <div v-if="wasteResults.length" class="search-results waste-results">
      <button
        v-for="street in wasteResults"
        :key="street.street_code + street.building_number"
        type="button"
        @click="emit('selectStreet', street)"
      >
        {{ street.user_street_name }} {{ street.user_building_number }}
        <small>{{ street.zipcode }} Köln · {{ street.district }}</small>
      </button>
    </div>
    <p v-if="wasteLoading" class="card-placeholder compact">AWB-Daten werden geladen …</p>
    <p v-else-if="wasteError || wasteMessage" class="card-placeholder compact">
      {{ wasteError || wasteMessage }}
    </p>
    <div v-else-if="nextWaste.length" class="waste-list">
      <div v-for="item in nextWaste" :key="item.label">
        <span class="waste-dot" :class="`dot-${item.color}`"></span><strong>{{ item.label }}</strong
        ><b>{{ formatDay(item.date) }}</b>
      </div>
    </div>
    <p v-else-if="!location" class="card-placeholder compact">
      Wähle deinen Standort für deine nächsten Abholtermine.
    </p>
    <p v-if="wasteNotice" class="card-placeholder compact">{{ wasteNotice }}</p>
    <a class="card-link" href="https://www.awbkoeln.de/abfuhrkalender" target="_blank" rel="noopener noreferrer"
      >Zum AWB-Abfuhrkalender <ArrowUpRight :size="15" class="external-link-icon"
    /></a>
  </article>
</template>
