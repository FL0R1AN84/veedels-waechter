// @vitest-environment jsdom
import { createApp, h, nextTick, ref } from 'vue'
import L from 'leaflet'
import { expect, it, vi } from 'vitest'
import MapPanel from './MapPanel.vue'
import type { Mobility, MobilityRadius, MobilityType } from '../types'

function filterProps() {
  const selectedTypes = ref<MobilityType[]>(['bike', 'scooter', 'car'])
  const excludedProviders = ref<string[]>([])
  return () => ({
    selectedTypes: selectedTypes.value,
    excludedProviders: excludedProviders.value,
    'onUpdate:selectedTypes': (types: MobilityType[]) => { selectedTypes.value = types },
    'onUpdate:excludedProviders': (providers: string[]) => { excludedProviders.value = providers },
  })
}

it('preserves Leaflet classes and tiles when toggling location selection', async () => {
  const root = document.createElement('div')
  document.body.appendChild(root)
  const selecting = ref(false)
  const filters = filterProps()
  const app = createApp({
    render: () => h(MapPanel, {
      ...filters(),
      location: null, mobility: null, loading: false, error: '', radius: 500,
      selectingLocation: selecting.value, locationError: '',
    }),
  })

  try {
    app.mount(root)
    const map = root.querySelector('.map')!
    expect(map.classList.contains('leaflet-container')).toBe(true)
    expect(map.querySelector('.leaflet-tile-pane')).not.toBeNull()

    selecting.value = true
    await nextTick()
    expect(root.querySelector('.map-wrap')?.classList.contains('map-selecting')).toBe(true)
    expect(map.classList.contains('leaflet-container')).toBe(true)
    expect(map.querySelector('.leaflet-tile-pane')).not.toBeNull()

    selecting.value = false
    await nextTick()
    expect(root.querySelector('.map-wrap')?.classList.contains('map-selecting')).toBe(false)
    expect(map.classList.contains('leaflet-container')).toBe(true)
  } finally {
    app.unmount()
    root.remove()
  }
})

it('filters markers, nearby offers and counts by vehicle type and provider', async () => {
    const marker = Object.create(L.CircleMarker.prototype) as L.CircleMarker
    marker.bindPopup = vi.fn().mockReturnValue(marker)
    marker.addTo = vi.fn().mockReturnValue(marker)
    const markerSpy = vi.spyOn(L, 'circleMarker').mockReturnValue(marker)
    const root = document.createElement('div')
    document.body.appendChild(root)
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
    })

    const filters = filterProps()
    const app = createApp({
      render: () => h(MapPanel, {
        ...filters(),
        location: { label: 'Köln', lat: 50.94, lon: 6.96, street: '', number: '', addition: '' },
        mobility: mobility.value, loading: false, error: '', radius: 500, selectingLocation: false, locationError: '',
      }),
    })
    function checkbox(label: string) {
      const element = [...root.querySelectorAll('label')].find(item => item.textContent?.trim().startsWith(label))
      if (!element) throw new Error(`Filter not found: ${label}`)
      return element.querySelector<HTMLInputElement>('input')!
    }
    async function toggle(label: string) {
      checkbox(label).click()
      await nextTick()
    }
    function rows() {
      return [...root.querySelectorAll('.mobility-row')].map(row => row.textContent?.replace(/\s+/g, ' ').trim())
    }

    try {
      app.mount(root)
      expect(root.textContent).toContain('Innerhalb von 500 m Luftlinie')
      expect(root.querySelector('select')?.value).toBe('500')
      expect(markerSpy).toHaveBeenCalledTimes(3)
      expect(rows()).toEqual(['FahrräderZum Losradeln2', 'E-ScooterFür kurze Wege1', 'Carsharingcambio · Buchbarkeit prüfen–'])
      expect(root.querySelectorAll('.nearby-list > div')).toHaveLength(3)

      markerSpy.mockClear()
      await toggle('Call a Bike')
      expect(markerSpy).toHaveBeenCalledTimes(2)
      expect(rows()).toEqual(['FahrräderZum Losradeln1', 'E-ScooterFür kurze Wege1', 'Carsharingcambio · Buchbarkeit prüfen–'])
      expect(root.querySelectorAll('.nearby-list > div')).toHaveLength(2)
      expect(root.querySelector('.nearby-list')?.textContent).not.toContain('Call a Bike')
      await toggle('Bolt')
      expect(rows()).toEqual(['FahrräderZum Losradeln1', 'E-ScooterFür kurze Wege–', 'Carsharingcambio · Buchbarkeit prüfen–'])
      expect(root.querySelectorAll('.nearby-list > div')).toHaveLength(1)
      expect(root.querySelector('.nearby-list')?.textContent).not.toContain('Bolt')

      await toggle('KVB-Rad')
      expect(rows()).toEqual(['FahrräderZum Losradeln0', 'E-ScooterFür kurze Wege–', 'Carsharingcambio · Buchbarkeit prüfen–'])
      expect(root.querySelector('.nearby-list')).toBeNull()
      await toggle('KVB-Rad')
      await toggle('Fahrräder')
      await toggle('Carsharing')
      expect(rows()).toEqual(['E-ScooterFür kurze Wege–'])
      expect(root.querySelector('.nearby-list')).toBeNull()
      await toggle('E-Scooter')
      expect(rows()).toEqual([])
      expect(root.querySelector('.map-legend')).toBeNull()

      mobility.value = null
      await nextTick()
      mobility.value = {
        providers: [{ name: 'Bolt', available: true, updated: null }, { name: 'Voi', available: true, updated: null }],
        vehicles: [{ provider: 'Voi', type: 'scooter', lat: 50.93, lon: 6.95, distance: 500 }],
      }
      await nextTick()
      expect(root.querySelector('.mobility-filters')?.textContent).not.toContain('Bolt')
      expect(root.querySelector('.mobility-filters')?.textContent).not.toContain('Voi')
      await toggle('E-Scooter')
      expect(checkbox('Bolt').checked).toBe(false)
      expect(checkbox('Voi').checked).toBe(true)
      expect(rows()).toEqual(['E-ScooterFür kurze Wege1'])
      expect(root.querySelector('.nearby-list')?.textContent).toContain('Voi')
    } finally {
      app.unmount()
      root.remove()
      markerSpy.mockRestore()
    }
})

it('shows only providers for selected vehicle types and preserves their selections', async () => {
  const root = document.createElement('div')
  document.body.appendChild(root)
  const filters = filterProps()
  const app = createApp({
    render: () => h(MapPanel, {
      ...filters(),
      location: null, radius: 500, loading: false, error: '', selectingLocation: false, locationError: '',
      mobility: {
        vehicles: [],
        providers: [
          { name: 'KVB-Rad', available: true, updated: null },
          { name: 'Voi', available: true, updated: null },
          { name: 'cambio', available: false, updated: null },
        ],
      },
    }),
  })
  function filter(name: string) {
    const label = [...root.querySelectorAll('.mobility-filters label')].find(item => item.textContent?.trim().startsWith(name))
    return label?.querySelector<HTMLInputElement>('input') ?? null
  }
  async function toggle(name: string) {
    const input = filter(name)
    if (!input) throw new Error(`Filter not found: ${name}`)
    input.click()
    await nextTick()
  }
  try {
    app.mount(root)
    await toggle('KVB-Rad')
    await toggle('Fahrräder')
    await toggle('Carsharing')
    expect(filter('KVB-Rad')).toBeNull()
    expect(filter('cambio')).toBeNull()
    expect(filter('Voi')).not.toBeNull()
    await toggle('E-Scooter')
    expect(root.querySelectorAll('.mobility-filters fieldset')).toHaveLength(1)
    await toggle('Fahrräder')
    expect(filter('KVB-Rad')?.checked).toBe(false)
    expect(filter('Voi')).toBeNull()
    await toggle('Carsharing')
    expect(filter('cambio')).not.toBeNull()
  } finally {
    app.unmount()
    root.remove()
  }
})

it('shows a concise source and oldest available data timestamp', async () => {
  const root = document.createElement('div')
  document.body.appendChild(root)
  const filters = filterProps()
  const mobility = ref<Mobility>({
    vehicles: [],
    providers: [
      { name: 'KVB-Rad', available: true, updated: '2026-12-10T17:17:00Z' },
      { name: 'Dott', available: true, updated: '2026-12-10T17:20:00Z' },
      { name: 'cambio', available: false, updated: '2026-12-10T16:00:00Z' },
    ],
  })
  const app = createApp({
    render: () => h(MapPanel, {
      ...filters(), location: { label: 'Köln', lat: 50.94, lon: 6.96, street: '', number: '', addition: '' },
      mobility: mobility.value, radius: 500, loading: false, error: '', selectingLocation: false, locationError: '',
    }),
  })
  try {
    app.mount(root)
    const note = root.querySelector('.provider-note')!
    expect(note.querySelector('a')?.href).toBe('https://www.mobilitaetsdaten.nrw/')
    expect(note.textContent).toContain('Ältester Datenstand: 10.12., 18:17 Uhr')
    expect(note.textContent).not.toContain('Nicht verfügbar')
    expect(root.querySelectorAll('.provider-note')).toHaveLength(1)
    mobility.value = { vehicles: [], providers: [{ name: 'cambio', available: false, updated: null }] }
    await nextTick()
    expect(root.querySelector('.provider-note')?.textContent).toContain('Datenstand nicht verfügbar')
  } finally {
    app.unmount()
    root.remove()
  }
})

it('updates Leaflet when its container changes size and disconnects on unmount', () => {
  const root = document.createElement('div')
  document.body.appendChild(root)
  const observe = vi.fn()
  const disconnect = vi.fn()
  const invalidate = vi.spyOn(L.Map.prototype, 'invalidateSize')
  let trigger: () => void = () => { throw new Error('Resize observer not initialized') }
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: ResizeObserverCallback) {
      trigger = () => callback([], this)
    }
    observe = observe
    disconnect = disconnect
    unobserve = vi.fn()
  })
  const filters = filterProps()
  const app = createApp({
    render: () => h(MapPanel, {
      ...filters(),
      location: null, mobility: null, loading: false, error: '', radius: 500,
      selectingLocation: false, locationError: '',
    }),
  })
  try {
    app.mount(root)
    expect(observe).toHaveBeenCalledWith(root.querySelector('.map'))
    trigger()
    expect(invalidate).toHaveBeenCalledWith({ animate: false, debounceMoveend: true })
  } finally {
    app.unmount()
    expect(disconnect).toHaveBeenCalledOnce()
    root.remove()
    invalidate.mockRestore()
    vi.unstubAllGlobals()
  }
})

it('shows cambio station counts and respects carsharing and provider filters', async () => {
  const marker = Object.create(L.CircleMarker.prototype) as L.CircleMarker
  marker.bindPopup = vi.fn().mockReturnValue(marker)
  marker.addTo = vi.fn().mockReturnValue(marker)
  const markerSpy = vi.spyOn(L, 'circleMarker').mockReturnValue(marker)
  const root = document.createElement('div')
  document.body.appendChild(root)
  const filters = filterProps()
  const app = createApp({
    render: () => h(MapPanel, {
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
      loading: false, error: '', radius: 500, selectingLocation: false, locationError: '',
    }),
  })
  async function toggle(label: string) {
    const element = [...root.querySelectorAll('label')].find(item => item.textContent?.trim().startsWith(label))
    if (!element) throw new Error(`Filter not found: ${label}`)
    element.querySelector<HTMLInputElement>('input')!.click()
    await nextTick()
  }
  try {
    app.mount(root)
    expect(markerSpy).toHaveBeenCalledTimes(1)
    expect(root.querySelector('.car-icon')?.parentElement?.textContent).toContain('prüfen2')
    expect(root.querySelector('.nearby-list')?.textContent).toContain('cambio · Lux · 2 Autos')
    expect(root.querySelector('.nearby-list')?.textContent).not.toContain('Außerhalb')
    const note = root.querySelector('.provider-note')!
    expect(note.textContent).toContain('cambio Mobilitätsservice GmbH & Co. KG')
    expect(note.textContent).toContain('STATTAUTO Köln Gesellschaft für Car Sharing mbH')
    expect(note.textContent).toContain('Daten gefiltert und aufbereitet')
    expect(note.querySelector('a[href="https://www.mobilitaetsdaten.nrw/dataset/cambio-rheinland"]')).not.toBeNull()
    expect(note.querySelector('a[href="https://www.govdata.de/dl-de/by-2-0"]')?.textContent).toContain('dl-de/by-2-0')
    expect([...root.querySelectorAll<HTMLAnchorElement>('a[href^="https://"]')].every(link =>
      link.target === '_blank' && link.querySelector('.external-link-icon'),
    )).toBe(true)
    expect(root.querySelector('.live-badge')).toBeNull()
    await toggle('cambio')
    expect(root.querySelector('.car-icon')?.parentElement?.textContent).toContain('prüfen0')
    expect(root.querySelector('.nearby-list')).toBeNull()
    expect(root.querySelector('.provider-note')?.textContent).not.toContain('STATTAUTO')
    await toggle('cambio')
    expect(root.querySelector('.provider-note')?.textContent).toContain('STATTAUTO')
    await toggle('Carsharing')
    expect(root.querySelector('.car-icon')).toBeNull()
    expect(root.querySelector('.nearby-list')).toBeNull()
    expect(root.querySelector('.provider-note')?.textContent).not.toContain('STATTAUTO')
  } finally {
    app.unmount()
    root.remove()
    markerSpy.mockRestore()
  }
})

it('filters vehicles and stations at each selected radius boundary', async () => {
    const marker = Object.create(L.CircleMarker.prototype) as L.CircleMarker
    marker.bindPopup = vi.fn().mockReturnValue(marker)
    marker.addTo = vi.fn().mockReturnValue(marker)
    const markerSpy = vi.spyOn(L, 'circleMarker').mockReturnValue(marker)
    const root = document.createElement('div')
    document.body.appendChild(root)
    const radius = ref<MobilityRadius>(500)
    const distances = [500, 501, 750, 751, 1000, 1001]
    const filters = filterProps()
    const app = createApp({
      render: () => h(MapPanel, {
        ...filters(),
        location: { label: 'Köln', lat: 50.94, lon: 6.96, street: '', number: '', addition: '' },
        mobility: {
          providers: [{ name: 'KVB-Rad', available: true, updated: null }, { name: 'cambio', available: true, updated: null }],
          vehicles: distances.map((distance, index) => ({ provider: 'KVB-Rad', type: 'bike' as const, lat: 50.94 + index / 1000, lon: 6.96, distance })),
          stations: distances.map((distance, index) => ({ provider: 'cambio', name: `Station ${distance}`, lat: 50.94 + index / 1000, lon: 6.96, distance, count: 1 })),
        },
        radius: radius.value, 'onUpdate:radius': (value: MobilityRadius) => { radius.value = value },
        loading: false, error: '', selectingLocation: false, locationError: '',
      }),
    })
    try {
      app.mount(root)
      const select = root.querySelector<HTMLSelectElement>('select')!
      expect([...select.options].map(option => option.value)).toEqual(['500', '750', '1000'])
      for (const [value, count, text] of [[500, 1, '500 m'], [750, 3, '750 m'], [1000, 5, '1 km']] as const) {
        markerSpy.mockClear()
        select.value = String(value)
        select.dispatchEvent(new Event('change', { bubbles: true }))
        await nextTick()
        expect(radius.value).toBe(value)
        expect(root.textContent).toContain(`Innerhalb von ${text} Luftlinie`)
        expect(root.querySelector('.bike-icon')?.parentElement?.textContent).toContain(`Losradeln${count}`)
        expect(root.querySelector('.car-icon')?.parentElement?.textContent).toContain(`prüfen${count}`)
        if (value !== 500) expect(markerSpy).toHaveBeenCalledTimes(count * 2)
      }
      expect(root.querySelector('.nearby-list')?.textContent).not.toContain('1001')
    } finally {
      app.unmount()
      root.remove()
      markerSpy.mockRestore()
    }
})
