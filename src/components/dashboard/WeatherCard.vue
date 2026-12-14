<script setup lang="ts">
import {
  ArrowUpRight,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  Wind,
  Moon,
  Sun,
} from '@lucide/vue';
import { computed } from 'vue';
import type { Location, WarningResponse, Weather } from '../../types';
import { weatherLabel } from '../../utils/weather';
import WarningBanner from './WarningBanner.vue';

const props = defineProps<{
  weather: Weather | null;
  error: string;
  hasLocation: boolean;
  todayKey: string;
  now: Date;
  warnings: WarningResponse | null;
  warningsError: string;
  location: Location | null;
}>();

const weatherIcons = {
  fog: CloudFog,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  snow: CloudSnow,
  storm: CloudLightning,
};
const weatherType = computed(() => {
  const code = props.weather?.current.weather_code;
  if (code === undefined || code === 0) return 'sunny';
  if (code <= 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if (code <= 57) return 'drizzle';
  if (code <= 67 || code <= 82) return 'rain';
  if (code <= 77 || code <= 86) return 'snow';
  return 'storm';
});
const weatherIcon = computed(() => {
  const type = weatherType.value;
  if (type !== 'sunny' && type !== 'cloudy') return weatherIcons[type];
  const sunrises = props.weather?.daily?.sunrise;
  const sunsets = props.weather?.daily?.sunset;
  const sunrise = Array.isArray(sunrises)
    ? sunrises.find((value) => typeof value === 'string' && value.startsWith(`${props.todayKey}T`))
    : undefined;
  const sunset = Array.isArray(sunsets)
    ? sunsets.find((value) => typeof value === 'string' && value.startsWith(`${props.todayKey}T`))
    : undefined;
  const localTime = new Intl.DateTimeFormat('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Europe/Berlin',
  }).format(props.now);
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
</script>

<template>
  <article class="dashboard-card weather-card">
    <div class="card-top">
      <span class="card-icon weather-icon"><Cloud :size="21" /></span>
      <h3 class="card-kicker">Wetter</h3>
    </div>
    <template v-if="weather">
      <div class="weather-main" :class="`weather-${weatherType}`">
        <span class="temperature">{{ Math.round(weather.current.temperature_2m) }}<sup>°</sup></span
        ><component :is="weatherIcon" :size="52" :stroke-width="1.25" />
      </div>
      <strong class="weather-description">{{ weatherLabel(weather.current.weather_code) }}</strong>
      <div class="weather-details">
        <span><Wind :size="15" /> {{ Math.round(weather.current.wind_speed_10m) }} km/h</span
        ><span><Droplets :size="15" /> {{ weather.daily.precipitation_probability_max[0] }} %</span>
      </div>
    </template>
    <p v-else class="card-placeholder">
      {{ error || (hasLocation ? 'Wetter wird geladen …' : 'Wähle deinen Standort für das Wetter in deinem Veedel.') }}
    </p>
    <WarningBanner
      :warnings="warnings"
      :error="warningsError"
      :location="location"
    />
    <p class="card-footnote">
      <a
        href="https://www.dwd.de/DE/forschung/wettervorhersage/num_modellierung/01_num_vorhersagemodelle/icon_beschreibung.html"
        target="_blank"
        rel="noopener noreferrer"
        >DWD-Modell <ArrowUpRight :size="12" class="external-link-icon"
      /></a>
      via
      <a href="https://open-meteo.com/en/docs" target="_blank" rel="noopener noreferrer"
        >Open-Meteo <ArrowUpRight :size="12" class="external-link-icon"
      /></a>
    </p>
  </article>
</template>
