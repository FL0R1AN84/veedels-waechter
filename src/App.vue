<script setup lang="ts">
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  CircleAlert,
  Clock3,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  LoaderCircle,
  LocateFixed,
  MapPin,
  Menu,
  Moon,
  RefreshCw,
  Search,
  ShieldCheck,
  Sun,
  Trash2,
  Waves,
  Wind,
  X,
} from '@lucide/vue';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { version as appVersion } from '../package.json';
import BrandName from './components/BrandName.vue';
import MapPanel from './components/MapPanel.vue';
import type {
  Location,
  Mobility,
  MobilityRadius,
  MobilityType,
  PhotonResponse,
  PoolHours,
  Street,
  WarningResponse,
  WasteEvent,
  Water,
  Weather,
} from './types';
import {
  api,
  closestPool,
  dwdWarningsUrl,
  formatDistance,
  inCologne,
  locationFromFeature,
  nextWasteEvents,
  usesMarienhofWasteCalendar,
  weatherLabel,
} from './utils';

const storageKey = 'veedels-waechter-settings-v1';
type Settings = {
  location: Location | null;
  wasteStreet: Street | null;
  wasteStreetManual: boolean;
  radius: MobilityRadius;
  selectedMobilityTypes: MobilityType[];
  excludedMobilityProviders: string[];
  theme: 'light' | 'dark' | 'system';
  themeSystemDark: boolean | null;
};
type NavigationSection = 'ueberblick' | 'umgebung';
const settings = ref<Settings>({
  location: null,
  wasteStreet: null,
  wasteStreetManual: false,
  radius: 500,
  selectedMobilityTypes: ['bike', 'scooter', 'car'],
  excludedMobilityProviders: [],
  theme: 'system',
  themeSystemDark: null,
});
const storageError = ref('');
const locationOpen = ref(false);
const mobileMenuOpen = ref(false);
const activeNavigationSection = ref<NavigationSection | null>(null);
const locationQuery = ref('');
const locationResults = ref<Location[]>([]);
const locationLoading = ref(false);
const locationError = ref('');
const selectingMapLocation = ref(false);
const mapLocationError = ref('');
const wasteOpen = ref(false);
const wasteForm = ref({ street: '', number: '', addition: '' });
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
const overviewLoading = ref(false);
const overviewUpdated = ref<Date | null>(null);
const overviewIncomplete = ref(false);
const now = ref(new Date());
let clockTimer: ReturnType<typeof setInterval> | undefined;
let locationVersion = 0;
let locationSearchVersion = 0;
let mobilityVersion = 0;
let wasteVersion = 0;
let warningsVersion = 0;
let waterVersion = 0;
let overviewVersion = 0;
let navigationScrollTimer: ReturnType<typeof setTimeout> | undefined;

const location = computed(() => settings.value.location);
const pool = computed(() => (location.value ? closestPool(location.value) : null));
const waterTrend = computed(() => {
  const current = water.value;
  if (!current || !Number.isFinite(current.value) || !Array.isArray(current.history)) return null;
  const currentTime = Date.parse(current.timestamp);
  if (!Number.isFinite(currentTime)) return null;
  const previous = current.history.reduce<NonNullable<Water['history']>[number] | null>(
    (latest, measurement) => {
      if (!measurement || typeof measurement.timestamp !== 'string') return latest;
      const time = Date.parse(measurement.timestamp);
      if (!Number.isFinite(measurement.value) || !Number.isFinite(time) || time >= currentTime || currentTime - time > 3600000)
        return latest;
      return !latest || time > Date.parse(latest.timestamp) ? measurement : latest;
    },
    null,
  );
  if (!previous) return null;
  return current.value > previous.value ? 'rising' : current.value < previous.value ? 'falling' : 'steady';
});
const weatherIcons = {
  fog: CloudFog,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  snow: CloudSnow,
  storm: CloudLightning,
};
const currentWeatherType = computed(() => {
  const code = weather.value?.current.weather_code;
  if (code === undefined || code === 0) return 'sunny';
  if (code <= 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if (code <= 57) return 'drizzle';
  if (code <= 67 || code <= 82) return 'rain';
  if (code <= 77 || code <= 86) return 'snow';
  return 'storm';
});
const currentWeatherIcon = computed(() => {
  const type = currentWeatherType.value;
  if (type !== 'sunny' && type !== 'cloudy') return weatherIcons[type];
  const sunrises = weather.value?.daily?.sunrise;
  const sunsets = weather.value?.daily?.sunset;
  const sunrise = Array.isArray(sunrises)
    ? sunrises.find((value) => typeof value === 'string' && value.startsWith(`${todayKey.value}T`))
    : undefined;
  const sunset = Array.isArray(sunsets)
    ? sunsets.find((value) => typeof value === 'string' && value.startsWith(`${todayKey.value}T`))
    : undefined;
  const localTime = new Intl.DateTimeFormat('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Europe/Berlin',
  }).format(now.value);
  if (
    !sunrise ||
    !sunset ||
    !/T(?:[01]\d|2[0-3]):[0-5]\d$/.test(sunrise) ||
    !/T(?:[01]\d|2[0-3]):[0-5]\d$/.test(sunset) ||
    sunrise >= sunset
  )
    return Cloud;
  const isDay = localTime >= sunrise.slice(11) && localTime < sunset.slice(11);
  return type === 'sunny' ? (isDay ? Sun : Moon) : isDay ? CloudSun : CloudMoon;
});
const currentWeatherIconClass = computed(() => `weather-${currentWeatherType.value}`);
const hasWarnings = computed(() => !!warnings.value?.warnings.length);
const warningClass = computed(() => {
  if (warningsError.value) return 'unavailable';
  if (!warnings.value) return 'loading';
  if (!hasWarnings.value) return 'clear';
  const severities = warnings.value.warnings.map((item) => item.severity?.toLowerCase());
  if (severities.includes('extreme')) return 'extreme';
  if (severities.includes('severe')) return 'severe';
  if (severities.includes('moderate')) return 'moderate';
  if (severities.includes('minor')) return 'minor';
  return 'moderate';
});
const nextWaste = computed(() => nextWasteEvents(wasteEvents.value ?? [], now.value));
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
const usesAutomaticWasteAddress = computed(
  () =>
    location.value &&
    usesMarienhofWasteCalendar(location.value) &&
    !settings.value.wasteStreetManual &&
    settings.value.wasteStreet?.user_street_name.toLocaleLowerCase('de-DE') === 'marienhof' &&
    settings.value.wasteStreet.user_building_number.replace(/\s/g, '') === '1'
);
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
const isDark = ref(false);
const themeQuery = window.matchMedia('(prefers-color-scheme: dark)');

function applyTheme() {
  isDark.value = settings.value.theme === 'system' ? themeQuery.matches : settings.value.theme === 'dark';
  document.documentElement.classList.toggle('dark', isDark.value);
}

function onSystemThemeChange() {
  if (settings.value.theme !== 'system') {
    settings.value.theme = 'system';
    settings.value.themeSystemDark = null;
    saveSettings();
  }
  applyTheme();
}

function saveSettings() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(settings.value));
    storageError.value = '';
  } catch {
    storageError.value = 'Deine Einstellungen konnten in diesem Browser nicht gespeichert werden.';
  }
}

function restoreSettings() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (!saved) return;
    const value: unknown = JSON.parse(saved);
    if (!value || typeof value !== 'object') throw new Error('Invalid settings');
    const parsed = value as Partial<Settings>;
    const stored = parsed.location;
    if (
      stored &&
      typeof stored.lat === 'number' &&
      typeof stored.lon === 'number' &&
      typeof stored.label === 'string' &&
      typeof stored.street === 'string' &&
      typeof stored.number === 'string' &&
      typeof stored.addition === 'string' &&
      inCologne(stored.lat, stored.lon)
    ) {
      settings.value.location = stored;
    }
    if (
      parsed.wasteStreet &&
      typeof parsed.wasteStreet.street_code === 'string' &&
      typeof parsed.wasteStreet.building_number === 'string' &&
      typeof parsed.wasteStreet.user_street_name === 'string' &&
      typeof parsed.wasteStreet.user_building_number === 'string'
    )
      settings.value.wasteStreet = parsed.wasteStreet;
    settings.value.wasteStreetManual = parsed.wasteStreetManual === true;
    if (parsed.radius === 500 || parsed.radius === 750 || parsed.radius === 1000) settings.value.radius = parsed.radius;
    if (
      Array.isArray(parsed.selectedMobilityTypes) &&
      parsed.selectedMobilityTypes.every((type) => type === 'bike' || type === 'scooter' || type === 'car')
    )
      settings.value.selectedMobilityTypes = parsed.selectedMobilityTypes;
    if (
      Array.isArray(parsed.excludedMobilityProviders) &&
      parsed.excludedMobilityProviders.every((provider) => typeof provider === 'string')
    )
      settings.value.excludedMobilityProviders = parsed.excludedMobilityProviders;
    if (
      (parsed.theme === 'light' || parsed.theme === 'dark') &&
      typeof parsed.themeSystemDark === 'boolean' &&
      parsed.themeSystemDark === themeQuery.matches
    ) {
      settings.value.theme = parsed.theme;
      settings.value.themeSystemDark = parsed.themeSystemDark;
    } else if (parsed.theme === 'light' || parsed.theme === 'dark') {
      saveSettings();
    }
  } catch {
    storageError.value = 'Gespeicherte Einstellungen konnten nicht gelesen werden.';
  }
}

function toggleTheme() {
  settings.value.theme = isDark.value ? 'light' : 'dark';
  settings.value.themeSystemDark = themeQuery.matches;
  applyTheme();
  saveSettings();
}

function updateActiveNavigation() {
  if (window.scrollY <= 0) {
    activeNavigationSection.value = null;
    return;
  }
  const headerBottom = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0;
  const activeLine = Math.max(headerBottom + 1, window.innerHeight / 2);
  const activeSection = (['ueberblick', 'umgebung'] as const).find((id) => {
    const section = document.getElementById(id);
    if (!section) return false;
    const bounds = section.getBoundingClientRect();
    const bottom =
      id === 'ueberblick'
        ? (document.getElementById('umgebung')?.getBoundingClientRect().top ?? bounds.bottom)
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

async function findLocation() {
  const version = ++locationSearchVersion;
  if (!locationQuery.value.trim()) {
    locationLoading.value = false;
    locationError.value = 'Bitte gib eine Adresse ein.';
    return;
  }
  locationLoading.value = true;
  locationError.value = '';
  locationResults.value = [];
  try {
    const response = await api<PhotonResponse>('geocode', { query: locationQuery.value.trim() });
    if (version !== locationSearchVersion) return;
    locationResults.value = response.features
      .map(locationFromFeature)
      .filter((item): item is Location => item !== null)
      .sort((a, b) => Number(!!b.street.trim() && !!b.number.trim()) - Number(!!a.street.trim() && !!a.number.trim()));
    if (!locationResults.value.length)
      locationError.value = 'Keine passende Adresse in Köln gefunden. Bitte prüfe deine Eingabe.';
  } catch {
    if (version === locationSearchVersion)
      locationError.value = 'Die Adresssuche ist gerade nicht erreichbar. Bitte versuche es erneut.';
  } finally {
    if (version === locationSearchVersion) locationLoading.value = false;
  }
}

async function locate() {
  const geolocation = navigator.geolocation;
  if (!geolocation) {
    locationError.value = 'Dein Browser unterstützt keine Standortbestimmung.';
    return;
  }
  const version = ++locationSearchVersion;
  locationLoading.value = true;
  locationError.value = '';
  locationResults.value = [];
  const getPosition = (maximumAge: number) =>
    new Promise<GeolocationPosition>((resolve, reject) => {
      geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 12000, maximumAge });
    });
  const getSuggestions = async (lat: number, lon: number) => {
    const response = await api<PhotonResponse>('reverse', { lat, lon });
    return response.features
      .map(locationFromFeature)
      .filter((item): item is Location => item !== null)
      .map((item) => ({ ...item, lat, lon }))
      .sort((a, b) => Number(!!b.street.trim() && !!b.number.trim()) - Number(!!a.street.trim() && !!a.number.trim()));
  };
  try {
    let position: GeolocationPosition;
    try {
      position = await getPosition(60000);
    } catch {
      if (version === locationSearchVersion)
        locationError.value = 'Der Standort konnte nicht ermittelt werden. Bitte prüfe die Standortfreigabe.';
      return;
    }
    if (version !== locationSearchVersion) return;
    let { latitude: lat, longitude: lon } = position.coords;
    if (!inCologne(lat, lon)) {
      locationError.value = 'Dein Standort liegt außerhalb von Köln.';
      return;
    }
    let suggestions: Location[];
    try {
      suggestions = await getSuggestions(lat, lon);
    } catch {
      if (version !== locationSearchVersion) return;
      locationResults.value = [{ label: 'Mein aktueller Standort', lat, lon, street: '', number: '', addition: '' }];
      locationError.value = 'Die Adresse konnte nicht ermittelt werden. Du kannst den Standort trotzdem verwenden.';
      return;
    }
    if (version !== locationSearchVersion) return;
    if (!suggestions.some((item) => item.street.trim() && item.number.trim())) {
      try {
        const freshPosition = await getPosition(0);
        if (version !== locationSearchVersion) return;
        const freshLat = freshPosition.coords.latitude;
        const freshLon = freshPosition.coords.longitude;
        if (inCologne(freshLat, freshLon)) {
          const freshSuggestions = await getSuggestions(freshLat, freshLon);
          if (version !== locationSearchVersion) return;
          if (freshSuggestions.length || !suggestions.length) {
            suggestions = freshSuggestions;
            lat = freshLat;
            lon = freshLon;
          }
        } else {
          locationError.value =
            'Die erneut ermittelte Position liegt außerhalb von Köln. Bitte prüfe die bisherigen Vorschläge.';
        }
      } catch {
        if (version !== locationSearchVersion) return;
        locationError.value =
          'Die erneute Standort- oder Adresssuche ist fehlgeschlagen. Bitte prüfe die bisherigen Vorschläge.';
      }
    }
    locationResults.value = suggestions;
    if (!suggestions.length) {
      locationResults.value = [{ label: 'Mein aktueller Standort', lat, lon, street: '', number: '', addition: '' }];
      if (!locationError.value)
        locationError.value =
          'Keine Adresse gefunden. Du kannst den Standort verwenden und die Abfuhradresse selbst eingeben.';
    } else if (!locationError.value && !suggestions.some((item) => item.street.trim() && item.number.trim())) {
      locationError.value =
        'Keine Hausnummer gefunden. Bitte prüfe die Vorschläge und ergänze gegebenenfalls die Abfuhradresse.';
    }
  } finally {
    if (version === locationSearchVersion) locationLoading.value = false;
  }
}

function closeLocation() {
  locationSearchVersion++;
  locationLoading.value = false;
  locationOpen.value = false;
}

function selectLocation(selected: Location) {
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

async function loadWarnings(selected = location.value) {
  const version = ++warningsVersion;
  warnings.value = null;
  warningsError.value = '';
  try {
    const data = await api<WarningResponse>('warnings', selected ? { lat: selected.lat, lon: selected.lon } : {});
    if (version === warningsVersion) warnings.value = data;
  } catch {
    if (version === warningsVersion) warningsError.value = 'Warnungen gerade nicht abrufbar.';
  }
}

function startMapSelection() {
  closeLocation();
  selectingMapLocation.value = true;
  mapLocationError.value = '';
  document.getElementById('umgebung')?.scrollIntoView({ behavior: 'smooth' });
}

function selectMapLocation(lat: number, lon: number) {
  if (!inCologne(lat, lon)) {
    mapLocationError.value = 'Bitte wähle einen Standort innerhalb von Köln.';
    return;
  }
  selectLocation({ label: 'Gewählter Kartenpunkt', lat, lon, street: '', number: '', addition: '' });
}

function clearLocation() {
  locationVersion++;
  mobilityVersion++;
  wasteVersion++;
  settings.value.location = null;
  settings.value.wasteStreet = null;
  settings.value.wasteStreetManual = false;
  weather.value = null;
  weatherError.value = '';
  poolHours.value = null;
  poolError.value = '';
  mobility.value = null;
  mobilityError.value = '';
  mobilityLoading.value = false;
  wasteEvents.value = null;
  wasteResults.value = [];
  wasteMessage.value = '';
  wasteError.value = '';
  wasteNotice.value = '';
  wasteLoading.value = false;
  refreshOverview();
  wasteOpen.value = false;
  closeLocation();
  selectingMapLocation.value = false;
  saveSettings();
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
    .catch(() => {
      if (version === locationVersion) weatherError.value = 'Wetterdaten sind gerade nicht verfügbar.';
    });
  const poolRequest = api<PoolHours>('pool', { slug: nearest.slug })
    .then((data) => {
      if (version === locationVersion) poolHours.value = data;
    })
    .catch(() => {
      if (version === locationVersion) poolError.value = 'Öffnungszeiten bitte direkt beim Bad prüfen.';
    });
  if (includeMobility) refreshMobility();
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
  await Promise.all([warningRequest, weatherRequest, poolRequest, wasteRequest]);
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
    .catch(() => {
      if (waterRequestVersion === waterVersion) waterError.value = 'Pegelstand gerade nicht verfügbar.';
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
    (location.value && (!settings.value.wasteStreet || (!includeMobility && wasteRequestInProgress)))
  );
  if (!overviewIncomplete.value) overviewUpdated.value = new Date();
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
  } catch {
    if (version === mobilityVersion) mobilityError.value = 'Sharing-Daten sind gerade nicht verfügbar.';
  } finally {
    if (version === mobilityVersion) mobilityLoading.value = false;
  }
}

function updateRadius(radius: MobilityRadius) {
  settings.value.radius = radius;
  saveSettings();
}

function updateMobilityTypes(types: MobilityType[]) {
  settings.value.selectedMobilityTypes = types;
  saveSettings();
}

function updateExcludedMobilityProviders(providers: string[]) {
  settings.value.excludedMobilityProviders = providers;
  saveSettings();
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
  } catch {
    if (version === wasteVersion) wasteError.value = 'Die AWB-Adresssuche ist gerade nicht verfügbar.';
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

async function loadWaste(street: Street) {
  const version = ++wasteVersion;
  wasteEvents.value = null;
  wasteError.value = '';
  wasteNotice.value = '';
  wasteMessage.value = '';
  wasteLoading.value = true;
  try {
    const response = await api<{ data: WasteEvent[]; unavailableYears: number[] }>('waste', {
      streetCode: street.street_code,
      buildingNumber: street.building_number,
    });
    if (version === wasteVersion) {
      wasteEvents.value = response.data;
      if (response.unavailableYears.length)
        wasteNotice.value = `Termine für ${response.unavailableYears.join(' und ')} sind derzeit nicht verfügbar.`;
      if (!nextWasteEvents(response.data).length)
        wasteMessage.value = response.unavailableYears.length
          ? 'Für den verfügbaren Zeitraum liegen keine kommenden Termine vor.'
          : 'Für diese Adresse hat die AWB keine kommenden Termine geliefert. Du kannst eine abweichende Abfuhradresse wählen.';
    }
  } catch {
    if (version === wasteVersion) wasteError.value = 'Die AWB-Termine sind gerade nicht verfügbar.';
  } finally {
    if (version === wasteVersion) wasteLoading.value = false;
  }
}

function formatDay(date: Date) {
  return new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' }).format(date);
}

function formatDataTime(value: string) {
  const localModelTime = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})$/);
  if (localModelTime) return `${localModelTime[3]}.${localModelTime[2]}. ${localModelTime[4]}`;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat('de-DE', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Europe/Berlin',
      }).format(date);
}

onMounted(() => {
  restoreSettings();
  applyTheme();
  themeQuery.addEventListener('change', onSystemThemeChange);
  window.addEventListener('scroll', onNavigationScroll, { passive: true });
  window.addEventListener('resize', updateActiveNavigation);
  window.addEventListener('wheel', endNavigationScroll, { passive: true });
  window.addEventListener('touchstart', endNavigationScroll, { passive: true });
  window.addEventListener('pointerdown', endNavigationScroll, { passive: true });
  window.addEventListener('keydown', endNavigationScroll);
  updateActiveNavigation();
  refreshOverview(true);
  clockTimer = setInterval(() => {
    now.value = new Date();
  }, 60000);
});
onUnmounted(() => {
  overviewVersion++;
  waterVersion++;
  locationSearchVersion++;
  themeQuery.removeEventListener('change', onSystemThemeChange);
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
    <header class="site-header">
      <a class="brand" href="#" aria-label="veedels.wächter Startseite">
        <BrandName />
      </a>
      <nav
        id="main-navigation"
        class="desktop-nav"
        aria-label="Hauptnavigation"
        :class="{ 'mobile-menu-open': mobileMenuOpen }"
      >
        <a
          href="#ueberblick"
          :class="{ 'nav-active': activeNavigationSection === 'ueberblick' }"
          @click="onNavigationClick('ueberblick')"
          >Überblick</a
        >
        <a
          href="#umgebung"
          :class="{ 'nav-active': activeNavigationSection === 'umgebung' }"
          @click="onNavigationClick('umgebung')"
          >Umgebung</a
        >
      </nav>
      <div class="header-actions">
        <button
          class="header-location"
          type="button"
          :aria-label="location?.label ? `Standort ändern: ${location.label}` : 'Standort wählen'"
          @click="locationOpen = true"
        >
          <MapPin :size="16" /><span>{{ location?.label || 'Standort wählen' }}</span
          ><span class="edit-label">Ändern</span>
        </button>
        <button
          class="icon-button theme-button"
          type="button"
          :aria-label="isDark ? 'Helles Design aktivieren' : 'Dunkles Design aktivieren'"
          @click="toggleTheme"
        >
          <Sun v-if="isDark" :size="19" /><Moon v-else :size="19" />
        </button>
        <button
          class="icon-button menu-button"
          type="button"
          aria-controls="main-navigation"
          :aria-label="mobileMenuOpen ? 'Menü schließen' : 'Menü öffnen'"
          :aria-expanded="mobileMenuOpen"
          @click="mobileMenuOpen = !mobileMenuOpen"
        >
          <X v-if="mobileMenuOpen" :size="19" /><Menu v-else :size="19" />
        </button>
      </div>
    </header>

    <main>
      <section id="dashboard" class="hero">
        <div class="hero-copy">
          <div class="eyebrow"><span class="eyebrow-line"></span> DEIN ALLTAG. DEIN KÖLN.</div>
          <h1>Alles, was dein<br /><em>Veedel</em> bewegt<span class="red-dot">.</span></h1>
          <p>Von der Wetterlage bis zur nächsten Müllabfuhr: Das Wichtigste aus deinem Veedel, auf einen Blick.</p>
          <button class="primary-button" type="button" @click="locationOpen = true">
            <MapPin :size="17" /> {{ location ? 'Standort ändern' : 'Mein Veedel entdecken' }} <ArrowRight :size="17" />
          </button>
        </div>
        <div class="hero-art" aria-hidden="true">
          <div class="hero-sun"></div>
          <div class="hero-orbit orbit-one"></div>
          <div class="hero-orbit orbit-two"></div>
          <div class="hero-card">
            <span class="mini-pin"><MapPin :size="19" /></span
            ><span><small>Home es</small><strong>wo d'r Dom es</strong></span>
          </div>
          <svg
            class="skyline"
            viewBox="40 168 680 290"
            fill="none"
            stroke="currentColor"
            stroke-width="3"
            stroke-linecap="round"
            stroke-linejoin="round"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M46 452V436L64 416H100V401H104V313L112 296L120 313V331L142 245L164 331V313L172 296L180 313V400H184V425L190 429L199 416H242L247 404L266 430H290L292 381L296 349L298 318L305 271L308 284L323 183L339 284L344 271L351 319L352 351H360L361 319L368 271L372 284L387 183L402 284L407 271L414 319L416 351H449V340L450 336L452 351L456 375L460 355L465 405L469 382L474 448C495 419 525 415 556 437V348H552Q547 348 546 342L544 334L550 332V328H557L560 274L563 328H570V332L577 334L575 342Q574 348 566 348V443C603 405 650 386 713 398V452H46Z"
            />
            <path d="M142 245V240M139 243H145M323 183V174M319 179H327M387 183V177M383 181H391" />
            <path
              d="M574 450Q630 394 713 419M574 450H713M591 439V450M603 431V450M615 424V450M628 419V450M640 416V450M653 414V450M666 413V450M680 414V450M694 416V450M707 418V450"
            />
          </svg>
          <span class="art-caption">JEFÖHL VUN HEIMAT ♡</span>
        </div>
      </section>

      <div id="ueberblick" class="content">
        <div v-if="storageError" class="notice warning-notice"><CircleAlert :size="18" />{{ storageError }}</div>
        <div class="section-heading dashboard-heading">
          <div>
            <div class="eyebrow"><span class="eyebrow-line"></span> GUT ZU WISSEN</div>
            <h2>Dein Veedel im Überblick<span class="red-dot">.</span></h2>
            <p>Alles Wichtige für deinen Tag in Köln.</p>
          </div>
          <div class="dashboard-actions">
            <div class="today-chip">{{ today }}</div>
            <div
              class="today-chip overview-time"
              aria-live="polite"
              title="Zeitpunkt des Abrufs; einzelne Datenquellen können älter sein."
            >
              <Clock3 :size="14" aria-hidden="true" />
              <span class="sr-only">Datenstand: </span
              >{{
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
              @click="refreshOverview()"
            >
              <RefreshCw :size="17" :class="{ spinning: overviewLoading }" />
            </button>
          </div>
        </div>
        <div class="dashboard-grid">
          <article class="dashboard-card weather-card">
            <div class="card-top">
              <span class="card-icon weather-icon"><Cloud :size="21" /></span>
              <h3 class="card-kicker">Wetter</h3>
            </div>
            <template v-if="weather">
              <div class="weather-main" :class="currentWeatherIconClass">
                <span class="temperature">{{ Math.round(weather.current.temperature_2m) }}<sup>°</sup></span
                ><component :is="currentWeatherIcon" :size="52" :stroke-width="1.25" />
              </div>
              <strong class="weather-description">{{ weatherLabel(weather.current.weather_code) }}</strong>
              <div class="weather-details">
                <span><Wind :size="15" /> {{ Math.round(weather.current.wind_speed_10m) }} km/h</span
                ><span><Droplets :size="15" /> {{ weather.daily.precipitation_probability_max[0] }} %</span>
              </div>
              <p class="card-footnote">
                <a
                  href="https://www.dwd.de/DE/leistungen/nwv_icon/nwv_icon.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  >DWD-Modell <ArrowUpRight :size="12" class="external-link-icon"
                /></a>
                via
                <a href="https://open-meteo.com/en/docs" target="_blank" rel="noopener noreferrer"
                  >Open-Meteo <ArrowUpRight :size="12" class="external-link-icon"
                /></a>
              </p>
            </template>
            <p v-else class="card-placeholder">
              {{
                weatherError ||
                (location ? 'Wetter wird geladen …' : 'Wähle deinen Standort für das Wetter in deinem Veedel.')
              }}
            </p>
          </article>
          <article class="dashboard-card water-card">
            <div class="card-top">
              <span class="card-icon water-icon"><Waves :size="21" /></span>
              <h3 class="card-kicker">Rheinpegel</h3>
            </div>
            <template v-if="water">
              <div class="water-value">
                <div>{{ Math.round(water.value) }} <span>cm</span></div>
                <span
                  v-if="waterTrend"
                  class="water-trend"
                  role="img"
                  :aria-label="waterTrend === 'rising' ? 'Pegel steigt' : waterTrend === 'falling' ? 'Pegel fällt' : 'Pegel gleichbleibend'"
                  :title="waterTrend === 'rising' ? 'Pegel steigt' : waterTrend === 'falling' ? 'Pegel fällt' : 'Pegel gleichbleibend'"
                ><component :is="waterTrend === 'rising' ? ArrowUp : waterTrend === 'falling' ? ArrowDown : ArrowRight" :size="52" :stroke-width="1.25" aria-hidden="true" /></span>
              </div>
              <p class="water-description">
                Wasserstand am Pegel Köln · {{ waterTrend ? 'Trend zur vorherigen Messung' : 'Trend nicht verfügbar' }}
              </p>
              <div class="water-graphic" aria-hidden="true">
                <svg viewBox="0 0 260 40" preserveAspectRatio="none">
                  <path
                    d="M0 22C30 5 38 39 68 22S106 5 136 22 174 39 204 22 238 5 260 19"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  />
                  <path
                    d="M0 32C30 15 38 49 68 32S106 15 136 32 174 49 204 32 238 15 260 29"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    opacity=".35"
                  />
                </svg>
              </div>
              <p class="card-footnote">
                <a
                  href="https://www.pegelonline.wsv.de/webservices/rest-api/v2/stations/K%C3%96LN/W/currentmeasurement.json"
                  target="_blank"
                  rel="noopener noreferrer"
                  >PEGELONLINE <ArrowUpRight :size="12" class="external-link-icon"
                /></a>
              </p>
            </template>
            <p v-else class="card-placeholder">{{ waterError || 'Pegelstand wird geladen …' }}</p>
          </article>
          <article class="dashboard-card pool-card">
            <div class="card-top">
              <span class="card-icon pool-icon">
                <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M5 7h9a4 4 0 0 1 4 4c0 3-1.5 5-3.5 5-2.5 0-2-3-5-3s-2.5 3-5 3C2.5 16 1 14 1 11a4 4 0 0 1 4-4z" />
                  <path d="M18 10h3M21 2v12c0 2-1 3-2 4l-3 3h-5M9 19h2v3H9z" />
                </svg>
              </span>
              <h3 class="card-kicker">Schwimmbad</h3>
            </div>
            <template v-if="pool">
              <div class="pool-name">{{ pool.name }}</div>
              <p class="pool-distance"><MapPin :size="14" /> {{ formatDistance(pool.distance) }} Luftlinie entfernt</p>
              <div v-if="poolHours" class="pool-hours">
                <span>{{ poolHours.date === todayKey ? 'HEUTE' : `STAND ${poolHours.date}` }}</span>
                <div v-for="hours in poolHours.hours" :key="hours.name">
                  <strong>{{
                    hours.name.replace(pool.name, '').replace('Öffnungszeiten', '').trim() || 'Schwimmbad'
                  }}</strong
                  ><b>{{ hours.closed ? 'Geschlossen' : hours.periods.join(', ') + ' Uhr' }}</b>
                </div>
              </div>
              <p v-else class="card-placeholder compact">{{ poolError || 'Öffnungszeiten werden geladen …' }}</p>
              <p class="card-footnote">Änderungen und Schließungen beim Bad prüfen.</p>
              <a
                class="card-link"
                :href="`https://koelnbaeder.de/baeder/${pool.slug}/#oeffnungszeiten`"
                target="_blank"
                rel="noopener noreferrer"
                >Öffnungszeiten & Hinweise <ArrowUpRight :size="15" class="external-link-icon"
              /></a>
            </template>
            <p v-else class="card-placeholder">Wähle deinen Standort und finde das nächste KölnBad.</p>
          </article>
          <article class="dashboard-card waste-card">
            <div class="card-top">
              <span class="card-icon waste-icon"><Trash2 :size="21" /></span>
              <h3 class="card-kicker">Müllabfuhr</h3>
            </div>
            <div v-if="location" class="waste-title">
              <button class="text-button" type="button" @click="wasteOpen = !wasteOpen">
                {{ wasteOpen ? 'Schließen' : 'Adresse ändern' }}
              </button>
            </div>
            <p v-if="settings.wasteStreet && !wasteOpen" class="waste-address">
              <MapPin :size="13" /> {{ settings.wasteStreet.user_street_name }}
              {{ settings.wasteStreet.user_building_number }}
            </p>
            <p v-if="usesAutomaticWasteAddress" class="card-footnote">
              Für deinen Standort wird automatisch der Müllkalender von Marienhof 1 verwendet.
            </p>
            <form v-if="wasteOpen" class="waste-form" @submit.prevent="findWasteStreet()">
              <label
                >Straße<input v-model="wasteForm.street" required autocomplete="street-address" placeholder="Straße"
              /></label>
              <div class="form-pair">
                <label>Hausnummer<input v-model="wasteForm.number" required placeholder="Nr." /></label
                ><label>Zusatz<input v-model="wasteForm.addition" placeholder="z. B. a" /></label>
              </div>
              <button class="small-button" type="submit" :disabled="wasteLoading">Adresse suchen</button>
            </form>
            <div v-if="wasteResults.length" class="search-results waste-results">
              <button
                v-for="street in wasteResults"
                :key="street.street_code + street.building_number"
                type="button"
                @click="selectWasteStreet(street)"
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
        </div>
        <div class="warning-strip" :class="`warning-${warningClass}`">
          <span v-if="hasWarnings" class="warning-symbol warning-alert"><CircleAlert :size="19" /></span>
          <span v-else-if="warnings" class="warning-symbol warning-clear-symbol"><ShieldCheck :size="19" /></span>
          <span v-else class="warning-symbol" aria-hidden="true"></span>
          <div>
            <strong>Wetterwarnungen für {{ location?.label ?? 'Köln' }}</strong>
            <p v-if="warningsError">{{ warningsError }} Bitte direkt beim DWD prüfen.</p>
            <p v-else-if="warnings?.warnings.length">
              {{ warnings.warnings.map((item) => item.headline).join(' · ') }} · Stand
              {{ formatDataTime(warnings.updated) }} Uhr.
            </p>
            <p v-else-if="warnings">Keine DWD-Warnungen gemeldet. Stand {{ formatDataTime(warnings.updated) }} Uhr.</p>
            <p v-else>Warnungen werden geladen …</p>
          </div>
          <a :href="dwdWarningsUrl(location)" target="_blank" rel="noopener noreferrer"
            >Zum DWD <ArrowUpRight :size="15" class="external-link-icon"
          /></a>
        </div>
        <MapPanel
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
          @cancel-location="selectingMapLocation = false"
        />
      </div>
    </main>
    <footer class="site-footer">
      <div>
        <strong><BrandName /></strong>
        <p>Mit ♥ für unser Kölle. · Version {{ appVersion }}</p>
      </div>
      <div>
        <span>Dein Standort bleibt in deinem Browser gespeichert.</span
        ><small>Für Datenabfragen werden benötigte Angaben an die jeweiligen Dienste übermittelt.</small>
      </div>
      <nav class="footer-links" aria-label="Rechtliche Informationen">
        <a href="/datenschutz/" rel="nofollow">Datenschutz</a>
        <a href="/impressum/" rel="nofollow">Impressum</a>
      </nav>
      <a href="#dashboard">Nach oben <ArrowDown :size="14" class="up-arrow" /></a>
    </footer>

    <div v-if="locationOpen" class="modal-backdrop" @click.self="closeLocation" @keydown.esc="closeLocation">
      <section class="location-modal" role="dialog" aria-modal="true" aria-labelledby="location-title">
        <button class="icon-button modal-close" type="button" aria-label="Schließen" @click="closeLocation">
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
              <dd>{{ location.label }}</dd>
            </div>
            <div v-if="settings.wasteStreet && hasDifferentWasteAddress">
              <dt>Abfuhradresse</dt>
              <dd>{{ settings.wasteStreet.user_street_name }} {{ settings.wasteStreet.user_building_number }}</dd>
            </div>
          </dl>
        </div>
        <form class="location-search" @submit.prevent="findLocation">
          <label class="sr-only" for="location-query">Adresse in Köln</label><Search :size="19" /><input
            id="location-query"
            v-model="locationQuery"
            autofocus
            placeholder="Straße und Hausnummer"
            autocomplete="street-address"
          /><button class="small-button" type="submit" :disabled="locationLoading">Suchen</button>
        </form>
        <button class="locate-button" type="button" :disabled="locationLoading" @click="locate">
          <LocateFixed :size="18" /> Aktuellen Standort verwenden <ArrowRight :size="16" />
        </button>
        <button class="locate-button map-location-button" type="button" @click="startMapSelection">
          <MapPin :size="18" /> Standort auf der Karte wählen <ArrowRight :size="16" />
        </button>
        <div role="status" aria-live="polite">
          <div v-if="locationLoading" class="location-loading">
            <LoaderCircle :size="21" class="spinning" aria-hidden="true" />
            <div>
              <strong>Standort wird gesucht …</strong>
              <span>Das kann einen Moment dauern.</span>
            </div>
          </div>
        </div>
        <p v-if="locationError" class="modal-feedback">{{ locationError }}</p>
        <div v-if="locationResults.length" class="search-results">
          <span>BITTE STANDORT BESTÄTIGEN</span
          ><button
            v-for="(result, index) in locationResults"
            :key="index"
            type="button"
            @click="selectLocation(result)"
          >
            <MapPin :size="15" /> {{ result.label }} <ArrowRight :size="15" />
          </button>
        </div>
        <button v-if="location || settings.wasteStreet" class="clear-location" type="button" @click="clearLocation">
          <Trash2 :size="17" aria-hidden="true" />
          Gespeicherten Standort und Abfuhradresse entfernen
        </button>
        <p class="privacy-note">
          Zur Suche werden Adresse bzw. Koordinaten an Photon übertragen. Es werden nur Standorte in Köln unterstützt.
        </p>
      </section>
    </div>
  </div>
</template>
