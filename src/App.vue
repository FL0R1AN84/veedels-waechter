<script setup lang="ts">
import { CircleAlert } from '@lucide/vue';
import { computed, inject, onMounted, onUnmounted, ref } from 'vue';
import { version as appVersion } from '../package.json';
import DeferredMapPanel from './components/DeferredMapPanel.vue';
import HeroSection from './components/HeroSection.vue';
import LocationDialog from './components/LocationDialog.vue';
import SiteFooter from './components/SiteFooter.vue';
import SiteHeader from './components/SiteHeader.vue';
import DashboardOverview from './components/dashboard/DashboardOverview.vue';
import VeedelHighlights from './components/dashboard/VeedelHighlights.vue';
import { useDashboardData } from './composables/useDashboardData';
import { useLocationSearch } from './composables/useLocationSearch';
import { useUserSettings } from './composables/useUserSettings';
import type { Location, PhotonResponse } from './types';
import { api } from './services/api';
import { inCologne, locationFromMapFeatures } from './utils/location';

const displayVersion = import.meta.env.MODE === 'development' ? `${appVersion}-rc` : appVersion;
type NavigationSection = 'ueberblick' | 'termine' | 'umgebung';
const {
  settings,
  storageError,
  isDark,
  themeQuery,
  saveSettings,
  restoreSettings,
  applyTheme,
  toggleTheme,
  onSystemThemeChange,
} = useUserSettings();
const locationOpen = ref(false);
const mobileMenuOpen = ref(false);
const activeNavigationSection = ref<NavigationSection | null>(null);
const locationQuery = ref('');
const locationSearch = useLocationSearch(locationQuery);
const {
  results: locationResults,
  loading: locationLoading,
  error: locationError,
  findLocation,
  locate,
  cancelSearch,
} = locationSearch;
const selectingMapLocation = ref(false);
const mapLocationError = ref('');
let mapSelectionVersion = 0;
const now = ref(inject('prerenderedAt', new Date()));
let clockTimer: ReturnType<typeof setInterval> | undefined;
let navigationScrollTimer: ReturnType<typeof setTimeout> | undefined;

const dashboard = useDashboardData(settings, now, saveSettings);
const {
  location,
  pool,
  nextWaste,
  usesAutomaticWasteAddress,
  wasteOpen,
  wasteForm,
  wasteResults,
  wasteMessage,
  wasteLoading,
  wasteError,
  wasteNotice,
  weather,
  weatherError,
  water,
  waterError,
  warnings,
  warningsError,
  poolHours,
  poolError,
  mobility,
  mobilityError,
  mobilityLoading,
  overviewLoading,
  overviewUpdated,
  overviewIncomplete,
  refreshMobility,
  findWasteStreet,
  selectWasteStreet,
  refreshOverview,
  resetLocationData,
  updateRadius,
  updateMobilityTypes,
  updateExcludedMobilityProviders,
  transit,
  transitError,
  transitLoading,
  refreshTransit,
} = dashboard;
const hasDifferentWasteAddress = computed(() => {
  const selected = location.value;
  const waste = settings.value.wasteStreet;
  if (!waste) return false;
  if (!selected?.street.trim() || !selected.number.trim()) return true;
  const normalizeStreet = (street: string) =>
    street.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de-DE');
  const normalizeNumber = (number: string) => number.normalize('NFC').replace(/\s/g, '').toLocaleLowerCase('de-DE');
  return (
    normalizeStreet(selected.street) !== normalizeStreet(waste.user_street_name) ||
    normalizeNumber(`${selected.number}${selected.addition}`) !== normalizeNumber(waste.user_building_number)
  );
});
const today = computed(() =>
  new Intl.DateTimeFormat('de-DE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Europe/Berlin',
  }).format(now.value)
);
const todayKey = computed(() =>
  new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Europe/Berlin',
  }).format(now.value)
);
const overviewTime = computed(() =>
  overviewUpdated.value
    ? new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' }).format(
        overviewUpdated.value
      )
    : ''
);
function updateActiveNavigation() {
  if (window.scrollY <= 0) {
    activeNavigationSection.value = null;
    return;
  }
  const headerBottom = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0;
  const activeLine = Math.max(headerBottom + 1, window.innerHeight / 2);
  const sections = ['ueberblick', 'termine', 'umgebung'] as const;
  const activeSection = sections.find((id, index) => {
    const section = document.getElementById(id);
    if (!section) return false;
    const bounds = section.getBoundingClientRect();
    const nextSection = sections[index + 1];
    const bottom = nextSection
      ? (document.getElementById(nextSection)?.getBoundingClientRect().top ?? bounds.bottom)
      : bounds.bottom;
    return bounds.top <= activeLine && bottom > activeLine;
  });
  activeNavigationSection.value = activeSection ?? null;
}

function endNavigationScroll() {
  clearTimeout(navigationScrollTimer);
  navigationScrollTimer = undefined;
}

function waitForNavigationScroll() {
  clearTimeout(navigationScrollTimer);
  navigationScrollTimer = setTimeout(endNavigationScroll, 150);
}

function onNavigationClick(section: NavigationSection) {
  mobileMenuOpen.value = false;
  activeNavigationSection.value = section;
  waitForNavigationScroll();
}

function onNavigationScroll() {
  if (window.scrollY <= 0) {
    endNavigationScroll();
    updateActiveNavigation();
  } else if (navigationScrollTimer !== undefined) {
    waitForNavigationScroll();
  } else {
    updateActiveNavigation();
  }
}

function closeLocation() {
  cancelSearch();
  locationOpen.value = false;
}

function selectLocation(selected: Location) {
  mapSelectionVersion++;
  selectingMapLocation.value = false;
  mapLocationError.value = '';
  settings.value.location = selected;
  settings.value.wasteStreet = null;
  settings.value.wasteStreetManual = false;
  saveSettings();
  closeLocation();
  locationResults.value = [];
  locationError.value = '';
  wasteForm.value = { street: selected.street, number: selected.number, addition: selected.addition };
  refreshOverview(true);
}

function startMapSelection() {
  mapSelectionVersion++;
  closeLocation();
  selectingMapLocation.value = true;
  mapLocationError.value = '';
  document.getElementById('umgebung')?.scrollIntoView({ behavior: 'smooth' });
}

async function selectMapLocation(lat: number, lon: number) {
  const requestVersion = ++mapSelectionVersion;
  if (!inCologne(lat, lon)) {
    mapLocationError.value = 'Bitte wähle einen Standort innerhalb von Köln.';
    return;
  }
  mapLocationError.value = 'Straße wird ermittelt …';
  try {
    const response = await api<PhotonResponse>('reverse', { lat, lon });
    if (requestVersion !== mapSelectionVersion) return;
    selectLocation(
      locationFromMapFeatures(response.features, lat, lon) ??
        { label: 'Gewählter Kartenpunkt', lat, lon, street: '', number: '', addition: '' }
    );
  } catch {
    if (requestVersion !== mapSelectionVersion) return;
    mapLocationError.value = 'Die Straße konnte nicht ermittelt werden. Bitte versuche es erneut oder wähle einen anderen Punkt.';
  }
}

function cancelMapSelection() {
  mapSelectionVersion++;
  selectingMapLocation.value = false;
}

function clearLocation() {
  resetLocationData();
  settings.value.location = null;
  settings.value.wasteStreet = null;
  settings.value.wasteStreetManual = false;
  refreshOverview();
  closeLocation();
  selectingMapLocation.value = false;
  saveSettings();
}

onMounted(() => {
  restoreSettings();
  applyTheme();
  themeQuery?.addEventListener('change', onSystemThemeChange);
  window.addEventListener('scroll', onNavigationScroll, { passive: true });
  window.addEventListener('resize', updateActiveNavigation);
  window.addEventListener('wheel', endNavigationScroll, { passive: true });
  window.addEventListener('touchstart', endNavigationScroll, { passive: true });
  window.addEventListener('pointerdown', endNavigationScroll, { passive: true });
  window.addEventListener('keydown', endNavigationScroll);
  updateActiveNavigation();
  refreshOverview(true);
  now.value = new Date();
  clockTimer = setInterval(() => {
    now.value = new Date();
  }, 60000);
});
onUnmounted(() => {
  themeQuery?.removeEventListener('change', onSystemThemeChange);
  window.removeEventListener('scroll', onNavigationScroll);
  window.removeEventListener('resize', updateActiveNavigation);
  window.removeEventListener('wheel', endNavigationScroll);
  window.removeEventListener('touchstart', endNavigationScroll);
  window.removeEventListener('pointerdown', endNavigationScroll);
  window.removeEventListener('keydown', endNavigationScroll);
  endNavigationScroll();
  if (clockTimer) clearInterval(clockTimer);
});
</script>

<template>
  <div class="app-shell">
    <SiteHeader
      :location="location"
      :is-dark="isDark"
      :mobile-menu-open="mobileMenuOpen"
      :active-navigation-section="activeNavigationSection"
      @open-location="locationOpen = true"
      @toggle-theme="toggleTheme"
      @toggle-menu="mobileMenuOpen = !mobileMenuOpen"
      @navigate="onNavigationClick"
    />

    <main>
      <HeroSection :has-location="!!location" @open-location="locationOpen = true" />

      <DashboardOverview
        :today="today"
        :today-key="todayKey"
        :now="now"
        :location="location"
        :weather="weather"
        :weather-error="weatherError"
        :water="water"
        :water-error="waterError"
        :pool="pool"
        :pool-hours="poolHours"
        :pool-error="poolError"
        :warnings="warnings"
        :warnings-error="warningsError"
        :waste-street="settings.wasteStreet"
        :waste-open="wasteOpen"
        :waste-form="wasteForm"
        :waste-results="wasteResults"
        :waste-loading="wasteLoading"
        :waste-error="wasteError"
        :waste-message="wasteMessage"
        :waste-notice="wasteNotice"
        :next-waste="nextWaste"
        :uses-automatic-waste-address="!!usesAutomaticWasteAddress"
        :overview-loading="overviewLoading"
        :overview-incomplete="overviewIncomplete"
        :overview-time="overviewTime"
        :storage-error="storageError"
        @refresh="refreshOverview()"
        @toggle-waste="wasteOpen = !wasteOpen"
        @update-waste-form="wasteForm = $event"
        @search-waste="findWasteStreet()"
        @select-waste-street="selectWasteStreet"
      />
      <div class="content veedel-map-content">
        <VeedelHighlights
          :now="now"
          :location="location"
          :transit="transit"
          :transit-error="transitError"
          :transit-loading="transitLoading"
          @refresh-transit="refreshTransit"
        />
        <DeferredMapPanel
          :location="location"
          :mobility="mobility"
          :loading="mobilityLoading"
          :error="mobilityError"
          :radius="settings.radius"
          :selected-types="settings.selectedMobilityTypes"
          :excluded-providers="settings.excludedMobilityProviders"
          :selecting-location="selectingMapLocation"
          :location-error="mapLocationError"
          @update:radius="updateRadius"
          @update:selected-types="updateMobilityTypes"
          @update:excluded-providers="updateExcludedMobilityProviders"
          @refresh="refreshMobility"
          @pick-location="selectMapLocation"
          @cancel-location="cancelMapSelection"
        />
      </div>
    </main>
    <SiteFooter :version="displayVersion" />

    <LocationDialog
      :open="locationOpen"
      :location="location"
      :waste-street="settings.wasteStreet"
      :has-different-waste-address="hasDifferentWasteAddress"
      :query="locationQuery"
      :loading="locationLoading"
      :error="locationError"
      :results="locationResults"
      :has-saved-address="!!(location || settings.wasteStreet)"
      @close="closeLocation"
      @update-query="locationQuery = $event"
      @search="findLocation"
      @locate="locate"
      @select-on-map="startMapSelection"
      @select-location="selectLocation"
      @clear-location="clearLocation"
    />
  </div>
</template>
