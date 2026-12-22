import { computed, onUnmounted, ref } from 'vue';
import type { Ref } from 'vue';
import type {
  Location,
  Mobility,
  DataSourceFailureReason,
  PoolHours,
  Street,
  WarningResponse,
  WasteEvent,
  Weather,
  Water,
  Transit,
} from '../types';
import { api, apiErrorMessage, dataSourceFailureDescription } from '../services/api';
import { closestPool } from '../utils/location';
import { nextWasteEvents, usesMarienhofWasteCalendar } from '../utils/waste';
import type { Settings } from './useUserSettings';

interface WasteForm {
  street: string;
  number: string;
  addition: string;
}

export function useDashboardData(settings: Ref<Settings>, now: Ref<Date>, saveSettings: () => void) {
  const location = computed(() => settings.value.location);
  const wasteOpen = ref(false);
  const wasteForm = ref<WasteForm>({ street: '', number: '', addition: '' });
  const wasteResults = ref<Street[]>([]);
  const wasteMessage = ref('');
  const wasteLoading = ref(false);
  const wasteEvents = ref<WasteEvent[] | null>(null);
  const wasteError = ref('');
  const wasteNotice = ref('');
  const weather = ref<Weather | null>(null);
  const weatherError = ref('');
  const water = ref<Water | null>(null);
  const waterError = ref('');
  const warnings = ref<WarningResponse | null>(null);
  const warningsError = ref('');
  const poolHours = ref<PoolHours | null>(null);
  const poolError = ref('');
  const mobility = ref<Mobility | null>(null);
  const mobilityError = ref('');
  const mobilityLoading = ref(false);
  const transit = ref<Transit | null>(null);
  const transitError = ref('');
  const transitLoading = ref(false);
  const overviewLoading = ref(false);
  const overviewUpdated = ref<Date | null>(null);
  const overviewIncomplete = ref(false);
  const pool = computed(() => (location.value ? closestPool(location.value) : null));
  const nextWaste = computed(() => nextWasteEvents(wasteEvents.value ?? [], now.value));
  const usesAutomaticWasteAddress = computed(
    () =>
      location.value &&
      usesMarienhofWasteCalendar(location.value) &&
      !settings.value.wasteStreetManual &&
      settings.value.wasteStreet?.user_street_name.toLocaleLowerCase('de-DE') === 'marienhof' &&
      settings.value.wasteStreet.user_building_number.replace(/\s/g, '') === '1'
  );
  let locationVersion = 0;
  let mobilityVersion = 0;
  let wasteVersion = 0;
  let warningsVersion = 0;
  let waterVersion = 0;
  let transitVersion = 0;
  let overviewVersion = 0;

  async function loadWarnings(selected = location.value) {
    const version = ++warningsVersion;
    warnings.value = null;
    warningsError.value = '';
    try {
      const data = await api<WarningResponse>('warnings', selected ? { lat: selected.lat, lon: selected.lon } : {});
      if (version === warningsVersion) warnings.value = data;
    } catch (error) {
      if (version === warningsVersion)
        warningsError.value = apiErrorMessage(error, 'DWD-Warnungen', 'Warnungen gerade nicht abrufbar.');
    }
  }

  async function refreshMobility() {
    const selected = location.value;
    if (!selected) return;
    const version = ++mobilityVersion;
    mobilityLoading.value = true;
    mobilityError.value = '';
    mobility.value = null;
    try {
      const data = await api<Mobility>('mobility', {
        lat: selected.lat,
        lon: selected.lon,
      });
      if (version === mobilityVersion) mobility.value = data;
    } catch (error) {
      if (version === mobilityVersion)
        mobilityError.value = apiErrorMessage(error, 'Sharing-Daten', 'Sharing-Daten sind gerade nicht verfügbar.');
    } finally {
      if (version === mobilityVersion) mobilityLoading.value = false;
    }
  }

  async function refreshTransit() {
    const selected = location.value;
    if (!selected) {
      transit.value = null;
      transitError.value = '';
      return;
    }
    const version = ++transitVersion;
    transitLoading.value = true;
    transitError.value = '';
    try {
      const data = await api<Transit>('transit', {
        lat: selected.lat,
        lon: selected.lon,
        street: selected.street,
        district: selected.district ?? '',
        label: selected.label,
      });
      if (version === transitVersion) transit.value = data;
    } catch (error) {
      if (version === transitVersion)
        transitError.value = apiErrorMessage(error, 'KVB-Abfahrten', 'KVB-Abfahrten sind gerade nicht verfügbar.');
    } finally {
      if (version === transitVersion) transitLoading.value = false;
    }
  }

  async function loadWaste(street: Street) {
    const version = ++wasteVersion;
    wasteEvents.value = null;
    wasteError.value = '';
    wasteNotice.value = '';
    wasteMessage.value = '';
    wasteLoading.value = true;
    try {
      const response = await api<{
        data: WasteEvent[];
        unavailableYears: number[];
        unavailableYearReasons?: { year: number; reason: DataSourceFailureReason }[];
      }>('waste', {
        streetCode: street.street_code,
        buildingNumber: street.building_number,
      });
      if (version === wasteVersion) {
        wasteEvents.value = response.data;
        if (response.unavailableYears.length) {
          const reasons = response.unavailableYearReasons
            ?.map(({ year, reason }) => {
              const description = dataSourceFailureDescription(reason);
              return `${year}${description ? `: ${description}` : ''}`;
            })
            .join('; ');
          wasteNotice.value = reasons
            ? `Abfuhrtermine teilweise nicht verfügbar (${reasons}).`
            : `Termine für ${response.unavailableYears.join(' und ')} sind derzeit nicht verfügbar.`;
        }
        if (!nextWasteEvents(response.data).length)
          wasteMessage.value = response.unavailableYears.length
            ? 'Für den verfügbaren Zeitraum liegen keine kommenden Termine vor.'
            : 'Für diese Adresse hat die AWB keine kommenden Termine geliefert. Du kannst eine abweichende Abfuhradresse wählen.';
      }
    } catch (error) {
      if (version === wasteVersion)
        wasteError.value = apiErrorMessage(error, 'AWB-Termine', 'Die AWB-Termine sind gerade nicht verfügbar.');
    } finally {
      if (version === wasteVersion) wasteLoading.value = false;
    }
  }

  async function selectWasteStreet(street: Street, manual = true) {
    settings.value.wasteStreet = street;
    settings.value.wasteStreetManual = manual;
    saveSettings();
    wasteOpen.value = false;
    wasteResults.value = [];
    await loadWaste(street);
  }

  async function findWasteStreet(automatic = false) {
    const version = ++wasteVersion;
    wasteLoading.value = true;
    wasteError.value = '';
    wasteMessage.value = '';
    wasteResults.value = [];
    try {
      const response = await api<{ data: Street[] }>('streets', wasteForm.value);
      if (version !== wasteVersion) return;
      wasteResults.value = response.data;
      if (!response.data.length)
        wasteMessage.value =
          'Diese Adresse wurde bei der AWB nicht gefunden. Bitte prüfe sie oder wähle eine andere Abfuhradresse.';
      else if (
        automatic &&
        response.data.length === 1 &&
        response.data[0] &&
        response.data[0].user_street_name.toLocaleLowerCase('de-DE') ===
          wasteForm.value.street.toLocaleLowerCase('de-DE') &&
        response.data[0].user_building_number.replace(/\s/g, '').toLocaleLowerCase('de-DE') ===
          `${wasteForm.value.number}${wasteForm.value.addition}`.replace(/\s/g, '').toLocaleLowerCase('de-DE')
      ) {
        await selectWasteStreet(response.data[0], false);
      } else wasteMessage.value = 'Bitte wähle die passende Abfuhradresse aus.';
    } catch (error) {
      if (version === wasteVersion)
        wasteError.value = apiErrorMessage(error, 'AWB-Adresssuche', 'Die AWB-Adresssuche ist gerade nicht verfügbar.');
    } finally {
      if (version === wasteVersion) wasteLoading.value = false;
    }
  }

  async function loadLocationData(includeMobility: boolean, preserveWasteForm: boolean) {
    const selected = location.value;
    if (!selected) return;
    const version = ++locationVersion;
    const warningRequest = loadWarnings(selected);
    const editingWaste = preserveWasteForm && (wasteOpen.value || wasteLoading.value);
    if (!editingWaste) wasteVersion++;
    weather.value = null;
    weatherError.value = '';
    poolHours.value = null;
    poolError.value = '';
    if (!editingWaste) {
      wasteEvents.value = null;
      wasteError.value = '';
      wasteNotice.value = '';
      wasteMessage.value = '';
      wasteResults.value = [];
      wasteLoading.value = false;
      wasteForm.value = { street: selected.street, number: selected.number, addition: selected.addition };
    }
    const nearest = closestPool(selected);
    const weatherRequest = api<Weather>('weather', { lat: selected.lat, lon: selected.lon })
      .then((data) => {
        if (version === locationVersion) {
          if (
            !Array.isArray(data.daily?.sunrise) ||
            !Array.isArray(data.daily?.sunset) ||
            !data.daily.sunrise.every(
              (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)
            ) ||
            !data.daily.sunset.every(
              (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)
            ) ||
            !data.daily.sunrise.length ||
            data.daily.sunrise.length !== data.daily.sunset.length
          ) {
            console.warn('Sonnenauf- und -untergang sind nicht verfügbar.');
          }
          weather.value = data;
        }
      })
      .catch((error: unknown) => {
        if (version === locationVersion)
          weatherError.value = apiErrorMessage(error, 'Wetterdaten', 'Wetterdaten sind gerade nicht verfügbar.');
      });
    const poolRequest = api<PoolHours>('pool', { slug: nearest.slug })
      .then((data) => {
        if (version === locationVersion) poolHours.value = data;
      })
      .catch((error: unknown) => {
        if (version === locationVersion)
          poolError.value = apiErrorMessage(error, 'Öffnungszeiten', 'Öffnungszeiten bitte direkt beim Bad prüfen.');
      });
    if (includeMobility) refreshMobility();
    const transitRequest = selected ? refreshTransit() : Promise.resolve();
    let wasteRequest: Promise<void> | undefined;
    if (editingWaste) {
      if (!wasteLoading.value && settings.value.wasteStreet) wasteRequest = loadWaste(settings.value.wasteStreet);
    } else if (
      usesMarienhofWasteCalendar(selected) &&
      !settings.value.wasteStreetManual &&
      !usesAutomaticWasteAddress.value
    ) {
      settings.value.wasteStreet = null;
      saveSettings();
      wasteForm.value = { street: 'Marienhof', number: '1', addition: '' };
      wasteRequest = findWasteStreet(true);
    } else if (settings.value.wasteStreet) wasteRequest = loadWaste(settings.value.wasteStreet);
    else if (selected.street && selected.number) {
      wasteForm.value = { street: selected.street, number: selected.number, addition: selected.addition };
      wasteRequest = findWasteStreet(true);
    } else {
      wasteMessage.value = 'Bitte wähle deine Abfuhradresse aus.';
    }
    await Promise.all([warningRequest, weatherRequest, poolRequest, wasteRequest, transitRequest]);
  }

  async function refreshOverview(includeMobility = false) {
    const version = ++overviewVersion;
    const waterRequestVersion = ++waterVersion;
    overviewLoading.value = true;
    overviewUpdated.value = null;
    overviewIncomplete.value = false;
    water.value = null;
    waterError.value = '';
    const waterRequest = api<Water>('water')
      .then((data) => {
        if (waterRequestVersion === waterVersion) water.value = data;
      })
      .catch((error: unknown) => {
        if (waterRequestVersion === waterVersion)
          waterError.value = apiErrorMessage(error, 'Pegelstand', 'Pegelstand gerade nicht verfügbar.');
      });
    const wasteRequestInProgress = wasteLoading.value;
    await Promise.all([
      waterRequest,
      location.value ? loadLocationData(includeMobility, !includeMobility) : loadWarnings(null),
    ]);
    if (version !== overviewVersion) return;
    overviewLoading.value = false;
    overviewIncomplete.value = !!(
      waterError.value ||
      warningsError.value ||
      weatherError.value ||
      poolError.value ||
      wasteError.value ||
      wasteNotice.value ||
      transitError.value ||
      (location.value && (!settings.value.wasteStreet || (!includeMobility && wasteRequestInProgress)))
    );
    if (!overviewIncomplete.value) overviewUpdated.value = new Date();
  }

  function resetLocationData() {
    locationVersion++;
    mobilityVersion++;
    wasteVersion++;
    weather.value = null;
    weatherError.value = '';
    poolHours.value = null;
    poolError.value = '';
    mobility.value = null;
    mobilityError.value = '';
    mobilityLoading.value = false;
    transitVersion++;
    transit.value = null;
    transitError.value = '';
    transitLoading.value = false;
    wasteEvents.value = null;
    wasteResults.value = [];
    wasteMessage.value = '';
    wasteError.value = '';
    wasteNotice.value = '';
    wasteLoading.value = false;
    wasteOpen.value = false;
  }

  function updateRadius(radius: Settings['radius']) {
    settings.value.radius = radius;
    saveSettings();
  }

  function updateMobilityTypes(types: Settings['selectedMobilityTypes']) {
    settings.value.selectedMobilityTypes = types;
    saveSettings();
  }

  function updateExcludedMobilityProviders(providers: string[]) {
    settings.value.excludedMobilityProviders = providers;
    saveSettings();
  }

  onUnmounted(() => {
    locationVersion++;
    mobilityVersion++;
    transitVersion++;
    wasteVersion++;
    warningsVersion++;
    waterVersion++;
    overviewVersion++;
  });

  return {
    location,
    pool,
    nextWaste,
    usesAutomaticWasteAddress,
    wasteOpen,
    wasteForm,
    wasteResults,
    wasteMessage,
    wasteLoading,
    wasteEvents,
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
    transit,
    transitError,
    transitLoading,
    overviewLoading,
    overviewUpdated,
    overviewIncomplete,
    loadWarnings,
    refreshMobility,
    refreshTransit,
    findWasteStreet,
    selectWasteStreet,
    refreshOverview,
    resetLocationData,
    updateRadius,
    updateMobilityTypes,
    updateExcludedMobilityProviders,
  };
}
