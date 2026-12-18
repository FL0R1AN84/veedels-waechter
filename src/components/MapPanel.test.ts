// @vitest-environment jsdom
import L from 'leaflet';
import { expect, it, vi } from 'vitest';
import { createApp, h, nextTick, ref } from 'vue';
import type { Mobility, MobilityRadius, MobilityType } from '../types';
import MapPanel from './MapPanel.vue';

function filterProps() {
  const selectedTypes = ref<MobilityType[]>(['bike', 'scooter', 'car']);
  const excludedProviders = ref<string[]>([]);
  return () => ({
    selectedTypes: selectedTypes.value,
    excludedProviders: excludedProviders.value,
    'onUpdate:selectedTypes': (types: MobilityType[]) => {
      selectedTypes.value = types;
    },
    'onUpdate:excludedProviders': (providers: string[]) => {
      excludedProviders.value = providers;
    },
  });
}

it('preserves Leaflet classes and tiles when toggling location selection', async () => {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const selecting = ref(false);
  const filters = filterProps();
  const app = createApp({
    render: () =>
      h(MapPanel, {
        ...filters(),
        location: null,
        mobility: null,
        loading: false,
        error: '',
        radius: 500,
        selectingLocation: selecting.value,
        locationError: '',
      }),
  });

  try {
    app.mount(root);
    const map = root.querySelector('.map')!;
    expect(map.classList.contains('leaflet-container')).toBe(true);
    expect(map.querySelector('.leaflet-tile-pane')).not.toBeNull();

    selecting.value = true;
    await nextTick();
    expect(root.querySelector('.map-wrap')?.classList.contains('map-selecting')).toBe(true);
    expect(map.classList.contains('leaflet-container')).toBe(true);
    expect(map.querySelector('.leaflet-tile-pane')).not.toBeNull();

    selecting.value = false;
    await nextTick();
    expect(root.querySelector('.map-wrap')?.classList.contains('map-selecting')).toBe(false);
    expect(map.classList.contains('leaflet-container')).toBe(true);
  } finally {
    app.unmount();
    root.remove();
  }
});

it('allows mouse navigation and applies layout-specific zoom for the selected radius', async () => {
  const mapSpy = vi.spyOn(L, 'map');
  const root = document.createElement('div');
  document.body.appendChild(root);
  const originalInnerWidth = window.innerWidth;
  const location = ref<{ label: string; lat: number; lon: number; street: string; number: string; addition: string } | null>(null);
  const radius = ref<MobilityRadius>(500);
  const app = createApp({
    render: () => h(MapPanel, {
      location: location.value, mobility: null, loading: false, error: '', radius: radius.value,
      selectedTypes: [], excludedProviders: [], selectingLocation: false, locationError: '',
    }),
  });
  try {
    app.mount(root);
    const map = mapSpy.mock.results[0]!.value;
    expect(map.scrollWheelZoom.enabled()).toBe(true);
    expect(map.dragging.enabled()).toBe(true);
    expect(root.querySelector('.map-recenter')).toBeNull();
    location.value = { label: 'Köln', lat: 50.94, lon: 6.96, street: '', number: '', addition: '' };
    await nextTick();
    map.setView([50.91, 6.99], 17, { animate: false });
    root.querySelector<HTMLButtonElement>('.map-recenter')!.click();
    expect(map.getCenter()).toMatchObject({ lat: 50.94, lng: 6.96 });
    expect(map.getZoom()).toBe(16);
    radius.value = 750;
    await nextTick();
    map.setZoom(17);
    root.querySelector<HTMLButtonElement>('.map-recenter')!.click();
    expect(map.getZoom()).toBe(15);
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    window.dispatchEvent(new Event('resize'));
    expect(map.getZoom()).toBe(14);
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalInnerWidth });
    window.dispatchEvent(new Event('resize'));
    expect(map.getZoom()).toBe(15);
    location.value = null;
    await nextTick();
    expect(root.querySelector('.map-recenter')).toBeNull();
  } finally {
    app.unmount();
    root.remove();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalInnerWidth });
    mapSpy.mockRestore();
  }
});

it('marks the selected location independently of vehicle filters and updates or removes it', async () => {
  const markerSpy = vi.spyOn(L, 'marker');
  const root = document.createElement('div');
  document.body.appendChild(root);
  const location = ref<{ label: string; lat: number; lon: number; street: string; number: string; addition: string } | null>(null);
  const app = createApp({
    render: () => h(MapPanel, {
      location: location.value, mobility: null, loading: false, error: '', radius: 500,
      selectedTypes: [], excludedProviders: [], selectingLocation: false, locationError: '',
    }),
  });
  try {
    app.mount(root);
    expect(markerSpy).not.toHaveBeenCalled();
    expect(root.querySelector('.map-legend')).toBeNull();
    location.value = { label: 'Köln', lat: 50.94, lon: 6.96, street: '', number: '', addition: '' };
    await nextTick();
    expect(markerSpy).toHaveBeenCalledTimes(1);
    const marker = markerSpy.mock.results[0]!.value;
    expect(marker.getLatLng()).toMatchObject({ lat: 50.94, lng: 6.96 });
    expect(root.querySelector('.location-marker')).not.toBeNull();
    expect(root.querySelector('.map-legend')?.textContent?.trim()).toBe('Standort');

    location.value = { ...location.value, lat: 50.95, lon: 6.97 };
    await nextTick();
    expect(markerSpy).toHaveBeenCalledTimes(1);
    expect(marker.getLatLng()).toMatchObject({ lat: 50.95, lng: 6.97 });
    location.value = null;
    await nextTick();
    expect(root.querySelector('.location-marker')).toBeNull();
    expect(root.querySelector('.map-legend')).toBeNull();
  } finally {
    app.unmount();
    root.remove();
    markerSpy.mockRestore();
  }
});

it('uses correct singular and plural labels in vehicle and carsharing popups', () => {
  const marker = Object.create(L.CircleMarker.prototype) as L.CircleMarker;
  marker.bindPopup = vi.fn().mockReturnValue(marker);
  marker.addTo = vi.fn().mockReturnValue(marker);
  const markerSpy = vi.spyOn(L, 'circleMarker').mockReturnValue(marker);
  const root = document.createElement('div');
  document.body.appendChild(root);
  const bike = { provider: 'KVB-Rad', type: 'bike' as const, lat: 50.93, lon: 6.95, distance: 100 };
  const scooter = { provider: 'Voi', type: 'scooter' as const, lat: 50.93, lon: 6.95, distance: 100 };
  const filters = filterProps();
  const app = createApp({
    render: () => h(MapPanel, {
      ...filters(),
      location: { label: 'Köln', lat: 50.94, lon: 6.96, street: '', number: '', addition: '' },
      mobility: {
        providers: [],
        vehicles: [
          bike, { ...bike, lat: 50.94 }, { ...bike, lat: 50.94 },
          scooter, { ...scooter, lat: 50.94 }, { ...scooter, lat: 50.94 },
        ],
        stations: [0, 1, 2].map(count => ({
          provider: 'cambio', name: `Station ${count}`, lat: 50.94, lon: 6.96, distance: 100, count,
        })),
      },
      loading: false, error: '', radius: 500, selectingLocation: false, locationError: '',
    }),
  });
  try {
    app.mount(root);
    const labels = vi.mocked(marker.bindPopup).mock.calls.map(call => (call[0] as HTMLElement).textContent);
    expect(labels).toEqual([
      'KVB-Rad · Fahrrad', 'KVB-Rad · 2 Fahrräder',
      'Voi · E-Scooter', 'Voi · 2 E-Scooter',
      'cambio · Station 0 · 0 Autos', 'cambio · Station 1 · 1 Auto', 'cambio · Station 2 · 2 Autos',
    ]);
  } finally {
    app.unmount();
    root.remove();
    markerSpy.mockRestore();
  }
});

it('filters markers, nearby offers and counts by vehicle type and provider', async () => {
  const marker = Object.create(L.CircleMarker.prototype) as L.CircleMarker;
  marker.bindPopup = vi.fn().mockReturnValue(marker);
  marker.addTo = vi.fn().mockReturnValue(marker);
  const markerSpy = vi.spyOn(L, 'circleMarker').mockReturnValue(marker);
  const root = document.createElement('div');
  document.body.appendChild(root);
  const mobility = ref<Mobility | null>({
    providers: [
      { name: 'KVB-Rad', available: true, updated: null },
      { name: 'Call a Bike', available: true, updated: null },
      { name: 'Bolt', available: true, updated: null },
      { name: 'Dott', available: false, updated: null },
    ],
    vehicles: [
      { provider: 'KVB-Rad', type: 'bike', lat: 50.93, lon: 6.95, distance: 100 },
      { provider: 'Call a Bike', type: 'bike', lat: 50.94, lon: 6.96, distance: 200 },
      { provider: 'Bolt', type: 'scooter', lat: 50.94, lon: 6.96, distance: 300 },
      { provider: 'KVB-Rad', type: 'bike', lat: 50.95, lon: 6.97, distance: 501 },
    ],
  });

  const filters = filterProps();
  const app = createApp({
    render: () =>
      h(MapPanel, {
        ...filters(),
        location: { label: 'Köln', lat: 50.94, lon: 6.96, street: '', number: '', addition: '' },
        mobility: mobility.value,
        loading: false,
        error: '',
        radius: 500,
        selectingLocation: false,
        locationError: '',
      }),
  });
  function checkbox(label: string) {
    const element = [...root.querySelectorAll('label')].find((item) => item.textContent?.trim().startsWith(label));
    if (!element) throw new Error(`Filter not found: ${label}`);
    return element.querySelector<HTMLInputElement>('input')!;
  }
  async function toggle(label: string) {
    checkbox(label).click();
    await nextTick();
  }
  function rows() {
    return [...root.querySelectorAll('.mobility-row')].map((row) => row.textContent?.replace(/\s+/g, ' ').trim());
  }

  try {
    app.mount(root);
    expect(root.textContent).toContain('Innerhalb von 500 m Luftlinie');
    expect(root.querySelector('select')?.value).toBe('500');
    expect(markerSpy).toHaveBeenCalledTimes(3);
    expect(rows()).toEqual(['FahrräderZum Losradeln2', 'E-ScooterFür kurze Wege1', 'CarsharingBuchbarkeit prüfen–']);
    expect(root.querySelectorAll('.nearby-list > div')).toHaveLength(3);

    markerSpy.mockClear();
    await toggle('Call a Bike');
    expect(markerSpy).toHaveBeenCalledTimes(2);
    expect(rows()).toEqual(['FahrräderZum Losradeln1', 'E-ScooterFür kurze Wege1', 'CarsharingBuchbarkeit prüfen–']);
    expect(root.querySelectorAll('.nearby-list > div')).toHaveLength(2);
    expect(root.querySelector('.nearby-list')?.textContent).not.toContain('Call a Bike');
    await toggle('Bolt');
    expect(rows()).toEqual(['FahrräderZum Losradeln1', 'E-ScooterFür kurze Wege–', 'CarsharingBuchbarkeit prüfen–']);
    expect(root.querySelectorAll('.nearby-list > div')).toHaveLength(1);
    expect(root.querySelector('.nearby-list')?.textContent).not.toContain('Bolt');

    await toggle('KVB-Rad');
    expect(rows()).toEqual(['FahrräderZum Losradeln0', 'E-ScooterFür kurze Wege–', 'CarsharingBuchbarkeit prüfen–']);
    expect(root.querySelector('.nearby-list')).toBeNull();
    await toggle('KVB-Rad');
    await toggle('Fahrräder');
    await toggle('Carsharing');
    expect(rows()).toEqual(['E-ScooterFür kurze Wege–']);
    expect(root.querySelector('.nearby-list')).toBeNull();
    await toggle('E-Scooter');
    expect(rows()).toEqual([]);
    expect(root.querySelector('.map-legend')?.textContent?.trim()).toBe('Standort');

    mobility.value = null;
    await nextTick();
    mobility.value = {
      providers: [
        { name: 'Bolt', available: true, updated: null },
        { name: 'Voi', available: true, updated: null },
      ],
      vehicles: [{ provider: 'Voi', type: 'scooter', lat: 50.93, lon: 6.95, distance: 500 }],
    };
    await nextTick();
    expect(root.querySelector('.mobility-filters')?.textContent).not.toContain('Bolt');
    expect(root.querySelector('.mobility-filters')?.textContent).not.toContain('Voi');
    await toggle('E-Scooter');
    expect(checkbox('Bolt').checked).toBe(false);
    expect(checkbox('Voi').checked).toBe(true);
    expect(rows()).toEqual(['E-ScooterFür kurze Wege1']);
    expect(root.querySelector('.nearby-list')?.textContent).toContain('Voi');
  } finally {
    app.unmount();
    root.remove();
    markerSpy.mockRestore();
  }
});

it('shows only providers for selected vehicle types and preserves their selections', async () => {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const filters = filterProps();
  const app = createApp({
    render: () =>
      h(MapPanel, {
        ...filters(),
        location: null,
        radius: 500,
        loading: false,
        error: '',
        selectingLocation: false,
        locationError: '',
        mobility: {
          vehicles: [],
          providers: [
            { name: 'KVB-Rad', available: true, updated: null },
            { name: 'Voi', available: true, updated: null },
            { name: 'cambio', available: false, updated: null },
          ],
        },
      }),
  });
  function filter(name: string) {
    const label = [...root.querySelectorAll('.mobility-filters label')].find((item) =>
      item.textContent?.trim().startsWith(name)
    );
    return label?.querySelector<HTMLInputElement>('input') ?? null;
  }
  async function toggle(name: string) {
    const input = filter(name);
    if (!input) throw new Error(`Filter not found: ${name}`);
    input.click();
    await nextTick();
  }
  try {
    app.mount(root);
    await toggle('KVB-Rad');
    await toggle('Fahrräder');
    await toggle('Carsharing');
    expect(filter('KVB-Rad')).toBeNull();
    expect(filter('cambio')).toBeNull();
    expect(filter('Voi')).not.toBeNull();
    await toggle('E-Scooter');
    expect(root.querySelectorAll('.mobility-filters fieldset')).toHaveLength(1);
    await toggle('Fahrräder');
    expect(filter('KVB-Rad')?.checked).toBe(false);
    expect(filter('Voi')).toBeNull();
    await toggle('Carsharing');
    expect(filter('cambio')).not.toBeNull();
  } finally {
    app.unmount();
    root.remove();
  }
});

it('omits the overall oldest data timestamp from source details', async () => {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const filters = filterProps();
  const mobility = ref<Mobility>({
    vehicles: [],
    providers: [
      { name: 'KVB-Rad', available: true, updated: '2026-12-10T17:17:00Z' },
      { name: 'Dott', available: true, updated: '2026-12-10T17:20:00Z' },
      { name: 'cambio', available: false, updated: '2026-12-10T16:00:00Z' },
    ],
  });
  const app = createApp({
    render: () =>
      h(MapPanel, {
        ...filters(),
        location: { label: 'Köln', lat: 50.94, lon: 6.96, street: '', number: '', addition: '' },
        mobility: mobility.value,
        radius: 500,
        loading: false,
        error: '',
        selectingLocation: false,
        locationError: '',
      }),
  });
  try {
    app.mount(root);
    const note = root.querySelector<HTMLElement>('#bike-sources')!;
    expect(note.style.display).toBe('none');
    expect(root.querySelector('.map-summary')?.textContent).not.toContain('Ältester Datenstand');
    root.querySelector<HTMLButtonElement>('button[aria-label="Datenquellen für Fahrräder"]')!.click();
    await nextTick();
    expect(note.style.display).not.toBe('none');
    mobility.value = { vehicles: [], providers: [{ name: 'cambio', available: false, updated: null }] };
    await nextTick();
    expect(root.querySelector('.map-summary')?.textContent).not.toContain('Ältester Datenstand');
  } finally {
    app.unmount();
    root.remove();
  }
});

it('updates Leaflet when its container changes size and disconnects on unmount', () => {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const observe = vi.fn();
  const disconnect = vi.fn();
  const invalidate = vi.spyOn(L.Map.prototype, 'invalidateSize');
  let trigger: () => void = () => {
    throw new Error('Resize observer not initialized');
  };
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: ResizeObserverCallback) {
        trigger = () => callback([], this);
      }
      observe = observe;
      disconnect = disconnect;
      unobserve = vi.fn();
    }
  );
  const filters = filterProps();
  const app = createApp({
    render: () =>
      h(MapPanel, {
        ...filters(),
        location: null,
        mobility: null,
        loading: false,
        error: '',
        radius: 500,
        selectingLocation: false,
        locationError: '',
      }),
  });
  try {
    app.mount(root);
    expect(observe).toHaveBeenCalledWith(root.querySelector('.map'));
    trigger();
    expect(invalidate).toHaveBeenCalledWith({ animate: false, debounceMoveend: true });
  } finally {
    app.unmount();
    expect(disconnect).toHaveBeenCalledOnce();
    root.remove();
    invalidate.mockRestore();
    vi.unstubAllGlobals();
  }
});

it('shows cambio station counts and respects carsharing and provider filters', async () => {
  const marker = Object.create(L.CircleMarker.prototype) as L.CircleMarker;
  marker.bindPopup = vi.fn().mockReturnValue(marker);
  marker.addTo = vi.fn().mockReturnValue(marker);
  const markerSpy = vi.spyOn(L, 'circleMarker').mockReturnValue(marker);
  const root = document.createElement('div');
  document.body.appendChild(root);
  const filters = filterProps();
  const app = createApp({
    render: () =>
      h(MapPanel, {
        ...filters(),
        location: { label: 'Köln', lat: 50.94, lon: 6.96, street: '', number: '', addition: '' },
        mobility: {
          providers: [{ name: 'cambio', available: true, updated: null }],
          vehicles: [],
          stations: [
            { provider: 'cambio', name: 'Lux', lat: 50.94, lon: 6.96, distance: 100, count: 2 },
            { provider: 'cambio', name: 'Außerhalb', lat: 50.95, lon: 6.97, distance: 501, count: 3 },
          ],
        },
        loading: false,
        error: '',
        radius: 500,
        selectingLocation: false,
        locationError: '',
      }),
  });
  async function toggle(label: string) {
    const element = [...root.querySelectorAll('label')].find((item) => item.textContent?.trim().startsWith(label));
    if (!element) throw new Error(`Filter not found: ${label}`);
    element.querySelector<HTMLInputElement>('input')!.click();
    await nextTick();
  }
  try {
    app.mount(root);
    expect(markerSpy).toHaveBeenCalledTimes(1);
    expect(markerSpy.mock.calls[0]![1]?.fillColor).toBe('#3a1768');
    expect(root.querySelector('.car-icon')?.parentElement?.textContent).toContain('prüfen2');
    expect(root.querySelector('.nearby-list')?.textContent).toContain('cambio · Lux · 2 Autos');
    expect(root.querySelector('.nearby-list')?.textContent).not.toContain('Außerhalb');
    const note = root.querySelector<HTMLElement>('#car-sources')!;
    expect(note.style.display).toBe('none');
    root.querySelector<HTMLButtonElement>('button[aria-label="Datenquellen für Carsharing"]')!.click();
    await nextTick();
    expect(note.style.display).not.toBe('none');
    expect(note.textContent).toContain('cambio Mobilitätsservice GmbH & Co. KG');
    expect(note.textContent).toContain('STATTAUTO Köln Gesellschaft für Car Sharing mbH');
    expect(note.textContent).toContain('Daten gefiltert und aufbereitet');
    expect(note.querySelector('a[href="https://www.mobilitaetsdaten.nrw/dataset/cambio-rheinland"]')).not.toBeNull();
    expect(note.querySelector('a[href="https://www.govdata.de/dl-de/by-2-0"]')?.textContent).toContain('dl-de/by-2-0');
    expect(
      [...root.querySelectorAll<HTMLAnchorElement>('a[href^="https://"]')].every(
        (link) => link.target === '_blank' && link.querySelector('.external-link-icon')
      )
    ).toBe(true);
    expect(root.querySelector('.live-badge')).toBeNull();
    await toggle('cambio');
    expect(root.querySelector('.car-icon')?.parentElement?.textContent).toContain('prüfen0');
    expect(root.querySelector('.nearby-list')).toBeNull();
    expect(root.querySelector('#car-sources')?.textContent).not.toContain('STATTAUTO');
    await toggle('cambio');
    expect(root.querySelector('#car-sources')?.textContent).toContain('STATTAUTO');
    await toggle('Carsharing');
    expect(root.querySelector('.car-icon')).toBeNull();
    expect(root.querySelector('.nearby-list')).toBeNull();
    expect(root.querySelector('#car-sources')).toBeNull();
  } finally {
    app.unmount();
    root.remove();
    markerSpy.mockRestore();
  }
});

it('shows cambio stations without vehicle counts when status data is stale', async () => {
  const marker = Object.create(L.CircleMarker.prototype) as L.CircleMarker;
  marker.bindPopup = vi.fn().mockReturnValue(marker);
  marker.addTo = vi.fn().mockReturnValue(marker);
  const markerSpy = vi.spyOn(L, 'circleMarker').mockReturnValue(marker);
  const root = document.createElement('div');
  document.body.appendChild(root);
  const filters = filterProps();
  const app = createApp({
    render: () =>
      h(MapPanel, {
        ...filters(),
        location: { label: 'Köln', lat: 50.94, lon: 6.96, street: '', number: '', addition: '' },
        mobility: {
          providers: [
            {
              name: 'cambio',
              available: true,
              updated: null,
              statusAvailable: false,
              statusUpdated: '2026-12-06T00:00:23Z',
              statusReason: 'stale_data',
            },
          ],
          vehicles: [],
          stations: [{ provider: 'cambio', name: 'Lux', lat: 50.94, lon: 6.96, distance: 100, count: null }],
        },
        loading: false,
        error: '',
        radius: 500,
        selectingLocation: false,
        locationError: '',
      }),
  });
  try {
    app.mount(root);
    expect(markerSpy).toHaveBeenCalledTimes(1);
    const popup = vi.mocked(marker.bindPopup).mock.calls[0]![0] as HTMLElement;
    expect(popup.textContent).toBe('cambio · Lux · Verfügbarkeit unbekannt');
    expect(root.querySelector('.nearby-list')?.textContent).toContain('cambio · Lux · Verfügbarkeit unbekannt');
    expect(root.querySelector('.car-icon')?.parentElement?.textContent).toContain('prüfen (nur Stationsanzeige)–');
    expect(root.querySelector('.mobility-filters')?.textContent).toContain('cambio (veraltete Daten');
    const note = root.querySelector<HTMLElement>('#car-sources')!;
    expect(note.style.display).toBe('none');
    expect(note.textContent).toContain('es liegen veraltete Daten vor (Stand: 06.12., 01:00 Uhr)');
    expect(note.textContent).toContain('Es werden nur Stationen ohne Verfügbarkeitszahlen angezeigt');
    expect(note.querySelectorAll('a[href*="cambio-rheinland"]')).toHaveLength(1);
    root.querySelector<HTMLButtonElement>('button[aria-label="Datenquellen für Carsharing"]')!.click();
    await nextTick();
    expect(note.style.display).not.toBe('none');
    const provider = [...root.querySelectorAll('label')].find((item) => item.textContent?.includes('cambio'))!;
    provider.querySelector<HTMLInputElement>('input')!.click();
    await nextTick();
    expect(root.querySelector('.nearby-list')).toBeNull();
    expect(note.textContent).not.toContain('Stand: 06.12., 01:00 Uhr');
  } finally {
    app.unmount();
    root.remove();
    markerSpy.mockRestore();
  }
});

it('shows stale Bolt vehicles with explicit stale labels', async () => {
  const marker = Object.create(L.CircleMarker.prototype) as L.CircleMarker;
  marker.bindPopup = vi.fn().mockReturnValue(marker);
  marker.addTo = vi.fn().mockReturnValue(marker);
  const markerSpy = vi.spyOn(L, 'circleMarker').mockReturnValue(marker);
  const root = document.createElement('div');
  document.body.appendChild(root);
  const filters = filterProps();
  const mobility = ref<Mobility>({
    providers: [{ name: 'Bolt', available: true, updated: new Date(Date.now() - 7200000).toISOString(), stale: true }],
    vehicles: [{ provider: 'Bolt', type: 'scooter', lat: 50.94, lon: 6.96, distance: 100 }],
  });
  const app = createApp({
    render: () =>
      h(MapPanel, {
        ...filters(),
        location: { label: 'Köln', lat: 50.94, lon: 6.96, street: '', number: '', addition: '' },
        mobility: mobility.value,
        loading: false,
        error: '',
        radius: 500,
        selectingLocation: false,
        locationError: '',
      }),
  });
  try {
    app.mount(root);
    expect(root.querySelector('.mobility-filters')?.textContent).toContain('Bolt (veraltete Daten · Stand:');
    expect(root.querySelector('.nearby-list')?.textContent).toContain('Bolt (veraltete Daten) · E-Scooter');
    expect(root.querySelector('.live-badge')).toBeNull();
    const popup = vi.mocked(marker.bindPopup).mock.calls[0]![0] as HTMLElement;
    expect(popup.textContent).toContain('(veraltete Daten)');

    root.querySelector<HTMLButtonElement>('button[aria-label="Datenquellen für E-Scooter"]')!.click();
    await nextTick();
    expect(root.querySelector('#scooter-sources')?.textContent).toContain('Bolt (MOBIDROM, veraltete Daten)');

    mobility.value = {
      providers: [{ name: 'Bolt', available: false, updated: null, reason: 'upstream_unavailable' }],
      vehicles: [],
    };
    await nextTick();
    expect(root.querySelector('.mobility-filters')?.textContent).toContain(
      'Bolt (nicht verfügbar: Datenquelle momentan nicht erreichbar (möglicher Ausfall))'
    );
    expect(root.querySelector('.mobility-filters')?.textContent).not.toContain('veraltete Daten');
  } finally {
    app.unmount();
    root.remove();
    markerSpy.mockRestore();
  }
});

it('shows and filters Flinkster stations without treating them as live availability', async () => {
  const marker = Object.create(L.CircleMarker.prototype) as L.CircleMarker;
  marker.bindPopup = vi.fn().mockReturnValue(marker);
  marker.addTo = vi.fn().mockReturnValue(marker);
  const markerSpy = vi.spyOn(L, 'circleMarker').mockReturnValue(marker);
  const root = document.createElement('div');
  document.body.appendChild(root);
  const filters = filterProps();
  const app = createApp({
    render: () =>
      h(MapPanel, {
        ...filters(),
        location: { label: 'Köln', lat: 50.94, lon: 6.96, street: '', number: '', addition: '' },
        mobility: {
          providers: [
            { name: 'Flinkster', available: true, updated: null, statusAvailable: false },
            { name: 'cambio', available: true, updated: null, statusAvailable: true },
          ],
          vehicles: [],
          stations: [
            { provider: 'Flinkster', name: 'Hbf', lat: 50.94, lon: 6.96, distance: 100, count: null },
            { provider: 'Flinkster', name: 'Weit', lat: 50.95, lon: 6.97, distance: 501, count: null },
            { provider: 'cambio', name: 'Lux', lat: 50.94, lon: 6.96, distance: 200, count: 2, url: 'https://www.cambio-carsharing.de/stationen/station/lux-12-28' },
          ],
        },
        loading: false,
        error: '',
        radius: 500,
        selectingLocation: false,
        locationError: '',
      }),
  });
  async function toggle(name: string) {
    const label = [...root.querySelectorAll('.mobility-filters label')].find((item) =>
      item.textContent?.trim().startsWith(name)
    )!;
    label.querySelector<HTMLInputElement>('input')!.click();
    await nextTick();
  }
  try {
    app.mount(root);
    expect(markerSpy).toHaveBeenCalledTimes(2);
    const popups = vi.mocked(marker.bindPopup).mock.calls.map(call => call[0] as HTMLElement)
    const flinksterLink = popups[0]!.querySelector('a')!
    expect(flinksterLink.href).toBe('https://www.flinkster.de/de/koeln')
    expect(flinksterLink.textContent).toContain('Flinkster-Standorte in Köln')
    const cambioLink = popups[1]!.querySelector('a')!
    expect(cambioLink.href).toBe('https://www.cambio-carsharing.de/stationen/station/lux-12-28')
    expect(cambioLink.textContent).toContain('Zur Station')
    expect(cambioLink.target).toBe('_blank')
    expect(cambioLink.rel).toBe('noopener noreferrer')
    expect(cambioLink.querySelector('.external-link-icon')).not.toBeNull()
    expect(root.querySelector('.nearby-list')?.textContent).toContain('Flinkster · Hbf · Verfügbarkeit unbekannt');
    expect(root.querySelector('.nearby-list')?.textContent).toContain('cambio · Lux · 2 Autos');
    expect(root.querySelector('.nearby-list')?.textContent).not.toContain('Weit');
    expect(root.querySelector('.mobility-filters')?.textContent).toContain('Flinkster (keine Echtzeitdaten)');
    expect(root.querySelector('.car-icon')?.parentElement?.textContent).toContain(
      'Flinkster, cambio · Buchbarkeit prüfen–'
    );
    expect(root.querySelector('.live-badge')).toBeNull();
    expect(root.querySelector('#car-sources')?.textContent).toContain(
      'Flinkster: MobiData BW führt die Daten als nicht dynamisch'
    );
    await toggle('Flinkster');
    expect(root.querySelector('.nearby-list')?.textContent).not.toContain('Flinkster');
    expect(root.querySelector('.car-icon')?.parentElement?.textContent).toContain('cambio · Buchbarkeit prüfen2');
    await toggle('Flinkster');
    await toggle('cambio');
    expect(root.querySelector('.car-icon')?.parentElement?.textContent).toContain(
      'Flinkster · Buchbarkeit prüfen (nur Stationsanzeige)–'
    );
    await toggle('Carsharing');
    expect(root.querySelector('.mobility-filters')?.textContent).not.toContain('Flinkster');
    expect(root.querySelector('.nearby-list')).toBeNull();
  } finally {
    app.unmount();
    root.remove();
    markerSpy.mockRestore();
  }
});

it('does not render unsafe station links', () => {
  const marker = Object.create(L.CircleMarker.prototype) as L.CircleMarker
  marker.bindPopup = vi.fn().mockReturnValue(marker)
  marker.addTo = vi.fn().mockReturnValue(marker)
  const markerSpy = vi.spyOn(L, 'circleMarker').mockReturnValue(marker)
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const root = document.createElement('div')
  document.body.appendChild(root)
  const app = createApp({
    render: () => h(MapPanel, {
      ...filterProps()(),
      location: { label: 'Köln', lat: 50.94, lon: 6.96, street: '', number: '', addition: '' },
      mobility: {
        providers: [{ name: 'cambio', available: true, updated: null }],
        vehicles: [],
        stations: [{ provider: 'cambio', name: 'Station', lat: 50.94, lon: 6.96, distance: 100, count: null, url: 'javascript:alert(1)' }],
      },
      loading: false, error: '', radius: 500, selectingLocation: false, locationError: '',
    }),
  })
  try {
    app.mount(root)
    const popup = vi.mocked(marker.bindPopup).mock.calls[0]![0] as HTMLElement
    expect(popup.querySelector('a')).toBeNull()
    expect(warning).toHaveBeenCalled()
  } finally {
    app.unmount()
    root.remove()
    markerSpy.mockRestore()
    warning.mockRestore()
  }
})

it('expires cambio counts while open and restores them when fresh data arrives', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-10T12:00:00Z'));
  const marker = Object.create(L.CircleMarker.prototype) as L.CircleMarker;
  marker.bindPopup = vi.fn().mockReturnValue(marker);
  marker.addTo = vi.fn().mockReturnValue(marker);
  const markerSpy = vi.spyOn(L, 'circleMarker').mockReturnValue(marker);
  const root = document.createElement('div');
  document.body.appendChild(root);
  const filters = filterProps();
  const mobility = ref<Mobility>({
    providers: [
      {
        name: 'cambio',
        available: true,
        updated: '2026-12-10T11:00:00Z',
        statusAvailable: true,
        statusUpdated: '2026-12-10T11:00:00Z',
      },
    ],
    vehicles: [],
    stations: [{ provider: 'cambio', name: 'Lux', lat: 50.94, lon: 6.96, distance: 100, count: 2 }],
  });
  const app = createApp({
    render: () =>
      h(MapPanel, {
        ...filters(),
        location: { label: 'Köln', lat: 50.94, lon: 6.96, street: '', number: '', addition: '' },
        mobility: mobility.value,
        loading: false,
        error: '',
        radius: 500,
        selectingLocation: false,
        locationError: '',
      }),
  });
  try {
    app.mount(root);
    expect(root.querySelector('.nearby-list')?.textContent).toContain('2 Autos');
    expect(root.querySelector('.car-icon')?.parentElement?.textContent).toContain('prüfen2');
    await vi.advanceTimersByTimeAsync(1);
    await nextTick();
    expect(root.querySelector('.nearby-list')?.textContent).toContain('Verfügbarkeit unbekannt');
    expect(root.querySelector('.nearby-list')?.textContent).not.toContain('2 Autos');
    expect(root.querySelector('.car-icon')?.parentElement?.textContent).toContain('prüfen (nur Stationsanzeige)–');
    expect(root.textContent).toContain('Stand: 10.12., 12:00 Uhr');
    const popup = vi.mocked(marker.bindPopup).mock.calls.at(-1)![0] as HTMLElement;
    expect(popup.textContent).toContain('Verfügbarkeit unbekannt');

    mobility.value = {
      providers: [
        {
          name: 'cambio',
          available: true,
          updated: '2026-12-10T12:00:00Z',
          statusAvailable: true,
          statusUpdated: '2026-12-10T12:00:00Z',
        },
      ],
      vehicles: [],
      stations: [{ provider: 'cambio', name: 'Lux', lat: 50.94, lon: 6.96, distance: 100, count: 1 }],
    };
    await nextTick();
    expect(root.querySelector('.nearby-list')?.textContent).toContain('1 Auto');
    expect(root.querySelector('.car-icon')?.parentElement?.textContent).toContain('prüfen1');
    expect(root.querySelector('#car-sources')?.textContent).not.toContain('keine Echtzeitdaten');
  } finally {
    app.unmount();
    root.remove();
    markerSpy.mockRestore();
    vi.useRealTimers();
  }
});

it('opens accessible source details for each mobility type and reports cambio status accurately', async () => {
  const marker = Object.create(L.CircleMarker.prototype) as L.CircleMarker;
  marker.bindPopup = vi.fn().mockReturnValue(marker);
  marker.addTo = vi.fn().mockReturnValue(marker);
  const markerSpy = vi.spyOn(L, 'circleMarker').mockReturnValue(marker);
  const root = document.createElement('div');
  document.body.appendChild(root);
  const filters = filterProps();
  const mobility = ref<Mobility>({
    providers: [{ name: 'cambio', available: true, updated: null, statusAvailable: false }],
    vehicles: [],
    stations: [{ provider: 'cambio', name: 'Station', lat: 50.94, lon: 6.96, distance: 100, count: null }],
  });
  const app = createApp({
    render: () =>
      h(MapPanel, {
        ...filters(),
        location: { label: 'Köln', lat: 50.94, lon: 6.96, street: '', number: '', addition: '' },
        mobility: mobility.value,
        loading: false,
        error: '',
        radius: 500,
        selectingLocation: false,
        locationError: '',
      }),
  });
  try {
    app.mount(root);
    const names = ['Fahrräder', 'E-Scooter', 'Carsharing'];
    const ids = ['bike-sources', 'scooter-sources', 'car-sources'];
    const expectedLinks = [
      [
        'https://gbfs.nextbike.net/maps/gbfs/v2/nextbike_kg/de/free_bike_status.json',
        'https://api.mobidata-bw.de/sharing/gbfs/v3/callabike/vehicle_status',
      ],
      [
        'https://gbfs.api.ridedott.com/public/v2/cologne/free_bike_status.json',
        'https://www.mobilitaetsdaten.nrw/dataset/voi-koeln',
        'https://www.mobilitaetsdaten.nrw/dataset/bolt-koeln-bonn',
      ],
      [
        'https://www.mobilitaetsdaten.nrw/dataset/cambio-rheinland',
        'https://mobidata-bw.de/dataset/carsharing',
        'https://www.govdata.de/dl-de/by-2-0',
      ],
    ];
    const expectedNames = [
      ['KVB-Rad (nextbike)', 'Call a Bike (MobiData BW)'],
      ['Dott', 'Voi (MOBIDROM)', 'Bolt (MOBIDROM)'],
      ['cambio (MOBIDROM)', 'Flinkster (MobiData BW)', 'dl-de/by-2-0'],
    ];
    for (let i = 0; i < names.length; i++) {
      const button = root.querySelector<HTMLButtonElement>(`button[aria-label="Datenquellen für ${names[i]}"]`)!;
      const panel = root.querySelector<HTMLElement>(`#${ids[i]}`)!;
      expect(button.getAttribute('aria-expanded')).toBe('false');
      expect(panel.style.display).toBe('none');
      button.click();
      await nextTick();
      expect(button.getAttribute('aria-expanded')).toBe('true');
      expect(button.getAttribute('aria-controls')).toBe(ids[i]);
      expect(panel.style.display).not.toBe('none');
      expect([...panel.querySelectorAll('a')].map((link) => link.href)).toEqual(expectedLinks[i]);
      expect([...panel.querySelectorAll('a')].map((link) => link.textContent?.trim())).toEqual(expectedNames[i]);
      expect(
        [...panel.querySelectorAll('a')].every(
          (link) =>
            link.target === '_blank' && link.rel.includes('noopener') && link.querySelector('.external-link-icon')
        )
      ).toBe(true);
      if (i > 0) expect(root.querySelector<HTMLElement>(`#${ids[i - 1]}`)?.style.display).toBe('none');
    }
    const car = root.querySelector('#car-sources')!;
    expect(car.querySelector('p')?.textContent).toContain('Carsharing Daten von: cambio (MOBIDROM)');
    expect(car.textContent).toContain('Weitere Carsharing-Anbieter sind derzeit nicht verfügbar');
    expect(car.textContent).toContain('keine Echtzeitdaten');
    mobility.value = {
      ...mobility.value,
      stations: [
        { provider: 'cambio', name: 'Station', lat: 50.94, lon: 6.96, distance: 100, count: null },
        { provider: 'cambio', name: 'Andere', lat: 50.94, lon: 6.96, distance: 200, count: 1 },
      ],
    };
    await nextTick();
    expect(root.querySelector('.mobility-filters')?.textContent).toContain('cambio (Echtzeitdaten unvollständig)');
    expect(car.textContent).toContain('nicht für alle Stationen aktuelle Verfügbarkeitsdaten');
    expect(root.querySelector('.car-icon')?.parentElement?.textContent).not.toContain('nur Stationsanzeige');
    mobility.value = {
      ...mobility.value,
      providers: [{ name: 'cambio', available: true, updated: null, statusAvailable: true }],
      stations: [{ provider: 'cambio', name: 'Station', lat: 50.94, lon: 6.96, distance: 100, count: 1 }],
    };
    await nextTick();
    expect(car.textContent).not.toContain('keine Echtzeitdaten');
    expect(car.textContent).toContain('Buchbarkeit prüfen');
    expect(root.querySelector('.car-icon')?.parentElement?.textContent).not.toContain('nur Stationsanzeige');
    const button = root.querySelector<HTMLButtonElement>('button[aria-label="Datenquellen für Carsharing"]')!;
    button.click();
    await nextTick();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect((car as HTMLElement).style.display).toBe('none');
  } finally {
    app.unmount();
    root.remove();
    markerSpy.mockRestore();
  }
});

it('filters vehicles and stations at each selected radius boundary', async () => {
  const marker = Object.create(L.CircleMarker.prototype) as L.CircleMarker;
  marker.bindPopup = vi.fn().mockReturnValue(marker);
  marker.addTo = vi.fn().mockReturnValue(marker);
  const markerSpy = vi.spyOn(L, 'circleMarker').mockReturnValue(marker);
  const root = document.createElement('div');
  document.body.appendChild(root);
  const radius = ref<MobilityRadius>(500);
  const distances = [500, 501, 750, 751, 1000, 1001];
  const filters = filterProps();
  const app = createApp({
    render: () =>
      h(MapPanel, {
        ...filters(),
        location: { label: 'Köln', lat: 50.94, lon: 6.96, street: '', number: '', addition: '' },
        mobility: {
          providers: [
            { name: 'KVB-Rad', available: true, updated: null },
            { name: 'cambio', available: true, updated: null },
          ],
          vehicles: distances.map((distance, index) => ({
            provider: 'KVB-Rad',
            type: 'bike' as const,
            lat: 50.94 + index / 1000,
            lon: 6.96,
            distance,
          })),
          stations: distances.map((distance, index) => ({
            provider: 'cambio',
            name: `Station ${distance}`,
            lat: 50.94 + index / 1000,
            lon: 6.96,
            distance,
            count: 1,
          })),
        },
        radius: radius.value,
        'onUpdate:radius': (value: MobilityRadius) => {
          radius.value = value;
        },
        loading: false,
        error: '',
        selectingLocation: false,
        locationError: '',
      }),
  });
  try {
    app.mount(root);
    const select = root.querySelector<HTMLSelectElement>('select')!;
    expect([...select.options].map((option) => option.value)).toEqual(['500', '750', '1000']);
    for (const [value, count, text] of [
      [500, 1, '500 m'],
      [750, 3, '750 m'],
      [1000, 5, '1 km'],
    ] as const) {
      markerSpy.mockClear();
      select.value = String(value);
      select.dispatchEvent(new Event('change', { bubbles: true }));
      await nextTick();
      expect(radius.value).toBe(value);
      expect(root.textContent).toContain(`Innerhalb von ${text} Luftlinie`);
      expect(root.querySelector('.bike-icon')?.parentElement?.textContent).toContain(`Losradeln${count}`);
      expect(root.querySelector('.car-icon')?.parentElement?.textContent).toContain(`prüfen${count}`);
      if (value !== 500) expect(markerSpy).toHaveBeenCalledTimes(count * 2);
    }
    expect(root.querySelector('.nearby-list')?.textContent).not.toContain('1001');
  } finally {
    app.unmount();
    root.remove();
    markerSpy.mockRestore();
  }
});
