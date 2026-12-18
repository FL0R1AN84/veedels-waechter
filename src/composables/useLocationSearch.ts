import { onUnmounted, ref } from 'vue';
import type { Ref } from 'vue';
import type { Location, PhotonResponse } from '../types';
import { api, apiErrorMessage } from '../services/api';
import { inCologne, locationFromFeature } from '../utils/location';

export function useLocationSearch(query: Ref<string>) {
  const results = ref<Location[]>([]);
  const loading = ref(false);
  const error = ref('');
  let version = 0;

  async function findLocation() {
    const requestVersion = ++version;
    if (!query.value.trim()) {
      loading.value = false;
      error.value = 'Bitte gib eine Adresse ein.';
      return;
    }
    loading.value = true;
    error.value = '';
    results.value = [];
    try {
      const response = await api<PhotonResponse>('geocode', { query: query.value.trim() });
      if (requestVersion !== version) return;
      results.value = response.features
        .map(locationFromFeature)
        .filter((item): item is Location => item !== null)
        .sort((a, b) => Number(!!b.street.trim() && !!b.number.trim()) - Number(!!a.street.trim() && !!a.number.trim()));
      if (!results.value.length) error.value = 'Keine passende Adresse in Köln gefunden. Bitte prüfe deine Eingabe.';
    } catch (requestError) {
      if (requestVersion === version)
        error.value = apiErrorMessage(
          requestError,
          'Adresssuche',
          'Die Adresssuche ist gerade nicht erreichbar. Bitte versuche es erneut.'
        );
    } finally {
      if (requestVersion === version) loading.value = false;
    }
  }

  async function locate() {
    const geolocation = navigator.geolocation;
    if (!geolocation) {
      error.value = 'Dein Browser unterstützt keine Standortbestimmung.';
      return;
    }
    const requestVersion = ++version;
    loading.value = true;
    error.value = '';
    results.value = [];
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
        if (requestVersion === version)
          error.value = 'Der Standort konnte nicht ermittelt werden. Bitte prüfe die Standortfreigabe.';
        return;
      }
      if (requestVersion !== version) return;
      let { latitude: lat, longitude: lon } = position.coords;
      if (!inCologne(lat, lon)) {
        error.value = 'Dein Standort liegt außerhalb von Köln.';
        return;
      }
      let suggestions: Location[];
      try {
        suggestions = await getSuggestions(lat, lon);
      } catch (lookupError) {
        if (requestVersion !== version) return;
        results.value = [{ label: 'Mein aktueller Standort', lat, lon, street: '', number: '', addition: '' }];
        error.value = apiErrorMessage(
          lookupError,
          'Adresssuche',
          'Die Adresse konnte nicht ermittelt werden. Du kannst den Standort trotzdem verwenden.'
        );
        return;
      }
      if (requestVersion !== version) return;
      if (!suggestions.some((item) => item.street.trim() && item.number.trim())) {
        try {
          const freshPosition = await getPosition(0);
          if (requestVersion !== version) return;
          const freshLat = freshPosition.coords.latitude;
          const freshLon = freshPosition.coords.longitude;
          if (inCologne(freshLat, freshLon)) {
            const freshSuggestions = await getSuggestions(freshLat, freshLon);
            if (requestVersion !== version) return;
            if (freshSuggestions.length || !suggestions.length) {
              suggestions = freshSuggestions;
              lat = freshLat;
              lon = freshLon;
            }
          } else {
            error.value = 'Die erneut ermittelte Position liegt außerhalb von Köln. Bitte prüfe die bisherigen Vorschläge.';
          }
        } catch (lookupError) {
          if (requestVersion !== version) return;
          error.value = apiErrorMessage(
            lookupError,
            'Adresssuche',
            'Die erneute Standort- oder Adresssuche ist fehlgeschlagen. Bitte prüfe die bisherigen Vorschläge.'
          );
        }
      }
      results.value = suggestions;
      if (!suggestions.length) {
        results.value = [{ label: 'Mein aktueller Standort', lat, lon, street: '', number: '', addition: '' }];
        if (!error.value)
          error.value = 'Keine Adresse gefunden. Du kannst den Standort verwenden und die Abfuhradresse selbst eingeben.';
      } else if (!error.value && !suggestions.some((item) => item.street.trim() && item.number.trim())) {
        error.value = 'Keine Hausnummer gefunden. Bitte prüfe die Vorschläge und ergänze gegebenenfalls die Abfuhradresse.';
      }
    } finally {
      if (requestVersion === version) loading.value = false;
    }
  }

  function cancelSearch() {
    version++;
    loading.value = false;
  }

  onUnmounted(cancelSearch);

  return { results, loading, error, findLocation, locate, cancelSearch };
}
