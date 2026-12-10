// @vitest-environment jsdom
import { createApp, h, nextTick, ref } from 'vue'
import L from 'leaflet'
import { expect, it, vi } from 'vitest'
import MapPanel from './MapPanel.vue'
import type { Mobility } from '../types'

it('preserves Leaflet classes and tiles when toggling location selection', async () => {
  const root = document.createElement('div')
  document.body.appendChild(root)
  const selecting = ref(false)
  const app = createApp({
    render: () => h(MapPanel, {
      location: null, mobility: null, loading: false, error: '',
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

    const app = createApp({
      render: () => h(MapPanel, {
        location: { label: 'Köln', lat: 50.94, lon: 6.96, street: '', number: '', addition: '' },
        mobility: mobility.value, loading: false, error: '', selectingLocation: false, locationError: '',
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
      expect(root.querySelector('select')).toBeNull()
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
      expect(checkbox('Bolt').checked).toBe(false)
      expect(checkbox('Voi').checked).toBe(true)
      await toggle('E-Scooter')
      expect(rows()).toEqual(['E-ScooterFür kurze Wege1'])
      expect(root.querySelector('.nearby-list')?.textContent).toContain('Voi')
    } finally {
      app.unmount()
      root.remove()
      markerSpy.mockRestore()
    }
})

it('shows cambio station counts and respects carsharing and provider filters', async () => {
  const marker = Object.create(L.CircleMarker.prototype) as L.CircleMarker
  marker.bindPopup = vi.fn().mockReturnValue(marker)
  marker.addTo = vi.fn().mockReturnValue(marker)
  const markerSpy = vi.spyOn(L, 'circleMarker').mockReturnValue(marker)
  const root = document.createElement('div')
  document.body.appendChild(root)
  const app = createApp({
    render: () => h(MapPanel, {
      location: { label: 'Köln', lat: 50.94, lon: 6.96, street: '', number: '', addition: '' },
      mobility: {
        providers: [{ name: 'cambio', available: true, updated: null }],
        vehicles: [],
        stations: [
          { provider: 'cambio', name: 'Lux', lat: 50.94, lon: 6.96, distance: 100, count: 2 },
          { provider: 'cambio', name: 'Außerhalb', lat: 50.95, lon: 6.97, distance: 501, count: 3 },
        ],
      },
      loading: false, error: '', selectingLocation: false, locationError: '',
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
    expect(root.textContent).toContain('Buchbarkeit kann abweichen')
    expect(root.querySelector('.live-badge')).toBeNull()
    await toggle('cambio')
    expect(root.querySelector('.car-icon')?.parentElement?.textContent).toContain('prüfen0')
    expect(root.querySelector('.nearby-list')).toBeNull()
    await toggle('cambio')
    await toggle('Carsharing')
    expect(root.querySelector('.car-icon')).toBeNull()
    expect(root.querySelector('.nearby-list')).toBeNull()
  } finally {
    app.unmount()
    root.remove()
    markerSpy.mockRestore()
  }
})
