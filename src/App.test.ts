// @vitest-environment jsdom
import { createApp, nextTick } from 'vue'
import type { App as VueApp } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { version } from '../package.json'
import App from './App.vue'

declare const jsdom: { window: { localStorage: Storage } }

vi.mock('./components/MapPanel.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    default: defineComponent({
      props: { selectingLocation: Boolean, locationError: String, radius: Number, selectedTypes: Array, excludedProviders: Array },
      emits: ['pickLocation', 'update:radius', 'update:selectedTypes', 'update:excludedProviders'],
      setup(props, { emit }) {
        return () => h('section', { id: 'umgebung' }, props.selectingLocation ? [
          h('p', props.locationError),
          h('button', { onClick: () => emit('pickLocation', 50.7374, 7.0982) }, 'Kartenpunkt außerhalb'),
          h('button', { onClick: () => emit('pickLocation', 50.90432, 6.9532822) }, 'Kartenpunkt in Köln'),
        ] : [
          h('button', { onClick: () => emit('update:radius', 750) }, `Umkreis ${props.radius}`),
          h('button', { onClick: () => emit('update:selectedTypes', []) }, `Arten ${props.selectedTypes?.join(',')}`),
          h('button', { onClick: () => emit('update:excludedProviders', ['Voi', 'KVB-Rad']) }, `Ausgeschlossen ${props.excludedProviders?.join(',')}`),
        ])
      },
    }),
  }
})

const storageKey = 'veedels-waechter-settings-v1'
const address = (name: string, code: string) => ({
  street_name: name, user_street_name: name, user_building_number: '1',
  building_number: '1', street_code: code, zipcode: '50969', district: 'Zollstock',
})

let app: VueApp<Element> | undefined
let root: HTMLDivElement
let fetchMock: Mock<(url: string, options: RequestInit) => Promise<{ ok: boolean; json?: () => Promise<unknown> }>>

async function settle() {
  await new Promise(resolve => setTimeout(resolve, 0))
  await nextTick()
}

function button(text: string): HTMLButtonElement {
  const found = [...root.querySelectorAll('button')].find(item => item.textContent?.includes(text))
  if (!found) throw new Error(`Button not found: ${text}`)
  return found
}

function input(selector: string, value: string) {
  const found = root.querySelector<HTMLInputElement>(selector)
  if (!found) throw new Error(`Input not found: ${selector}`)
  found.value = value
  found.dispatchEvent(new Event('input', { bubbles: true }))
}

function mountApp() {
  app = createApp(App)
  app.mount(root)
}

beforeEach(() => {
  vi.stubGlobal('localStorage', jsdom.window.localStorage)
  localStorage.clear()
  document.documentElement.classList.remove('dark')
  root = document.createElement('div')
  document.body.appendChild(root)
  vi.stubGlobal('matchMedia', vi.fn(() => ({
    matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  })))
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() })
  fetchMock = vi.fn(async (url: string, options: RequestInit) => {
    const service = new URL(url, 'http://localhost').searchParams.get('service')
    const data = options.body ? JSON.parse(String(options.body)) : {}
    let response: unknown
    switch (service) {
      case 'water': response = { value: 100, timestamp: '2026-12-09T12:00:00Z' }; break
      case 'warnings': response = { warnings: [], updated: '2026-12-09T12:00:00Z' }; break
      case 'weather': response = {
        current: { time: '2026-12-09T12:00', temperature_2m: 5, weather_code: 0, wind_speed_10m: 10 },
        daily: { precipitation_probability_max: [20] },
      }; break
      case 'pool': response = { date: '2026-12-09', hours: [] }; break
      case 'mobility': response = { providers: [], vehicles: [] }; break
      case 'geocode': return { ok: false }
      case 'streets': response = { data: [data.street === 'Marienhof' ? address('Marienhof', '2133') : address('Raderthalgürtel', '2577')] }; break
      case 'waste': response = {
        data: data.streetCode === '2133' ? [{ type: 'grey', day: 1, month: 1, year: 2099 }] : [],
        unavailableYears: [],
      }; break
      default: throw new Error(`Unexpected API service: ${service}`)
    }
    return { ok: true, json: async () => response }
  })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  app?.unmount()
  app = undefined
  root?.remove()
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe('dashboard interactions', () => {
  it('ignores an unsupported saved radius and keeps mobility requests bounded on the server', async () => {
    localStorage.setItem(storageKey, JSON.stringify({
      location: { label: 'Köln', lat: 50.94, lon: 6.96, street: '', number: '', addition: '' },
      radius: 5000,
    }))
    mountApp()
    await settle()

    const request = fetchMock.mock.calls.find(([url]) => url.includes('service=mobility'))
    expect(request).toBeDefined()
    expect(JSON.parse(String(request?.[1].body))).toEqual({ lat: 50.94, lon: 6.96 })
    expect(button('Umkreis 500')).toBeTruthy()
  })

  it('persists and restores a changed radius', async () => {
    mountApp()
    await settle()
    expect(button('Umkreis 500')).toBeTruthy()
    expect(localStorage.getItem(storageKey)).toBeNull()
    button('Umkreis 500').click()
    await nextTick()
    expect(JSON.parse(localStorage.getItem(storageKey)!)).toMatchObject({ radius: 750 })
    app?.unmount()
    app = undefined
    root.replaceChildren()
    mountApp()
    await settle()
    expect(button('Umkreis 750')).toBeTruthy()
  })

  it('persists and restores empty vehicle-type selection and excluded providers', async () => {
    mountApp()
    await settle()
    button('Arten bike,scooter,car').click()
    button('Ausgeschlossen ').click()
    await nextTick()
    expect(JSON.parse(localStorage.getItem(storageKey)!)).toMatchObject({
      selectedMobilityTypes: [], excludedMobilityProviders: ['Voi', 'KVB-Rad'],
    })
    app?.unmount()
    app = undefined
    root.replaceChildren()
    mountApp()
    await settle()
    expect(button('Arten ').textContent).toBe('Arten ')
    expect(button('Ausgeschlossen Voi,KVB-Rad')).toBeTruthy()
  })

  it('ignores malformed saved filter arrays while preserving valid settings', async () => {
    localStorage.setItem(storageKey, JSON.stringify({
      radius: 750, selectedMobilityTypes: ['bike', 'invalid'], excludedMobilityProviders: ['Voi', 42],
    }))
    mountApp()
    await settle()
    expect(button('Umkreis 750')).toBeTruthy()
    expect(button('Arten bike,scooter,car')).toBeTruthy()
    expect(button('Ausgeschlossen ').textContent).toBe('Ausgeschlossen ')
  })

  it('highlights only the navigation item for the section at the viewport reading line', async () => {
    const originalInnerHeight = window.innerHeight
    const originalScrollY = Object.getOwnPropertyDescriptor(window, 'scrollY')!
    const positions = {
      ueberblick: { top: 500, bottom: 1200 },
      umgebung: { top: 1300, bottom: 2200 },
    }
    const boundsSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.classList.contains('site-header')) return new DOMRect(0, 0, 500, 82)
      const bounds =
        this.id === 'ueberblick' ? positions.ueberblick : this.id === 'umgebung' ? positions.umgebung : null
      return bounds ? new DOMRect(0, bounds.top, 500, bounds.bottom - bounds.top) : new DOMRect()
    })

    try {
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: 900 })
      mountApp()
      await settle()

      const navigation = root.querySelector<HTMLElement>('#main-navigation')!
      const overviewLink = navigation.querySelector<HTMLAnchorElement>('a[href="#ueberblick"]')!
      const surroundingsLink = navigation.querySelector<HTMLAnchorElement>('a[href="#umgebung"]')!
      expect(navigation.querySelector('.nav-active')).toBeNull()

      positions.ueberblick = { top: 300, bottom: 1200 }
      window.dispatchEvent(new Event('scroll'))
      await nextTick()
      expect(navigation.querySelector('.nav-active')).toBeNull()

      Object.defineProperty(window, 'scrollY', { configurable: true, value: 100 })
      window.dispatchEvent(new Event('scroll'))
      await nextTick()
      expect(overviewLink.classList.contains('nav-active')).toBe(true)

      positions.ueberblick = { top: -900, bottom: 157.72 }
      positions.umgebung = { top: 157.72, bottom: 718.3 }
      window.dispatchEvent(new Event('scroll'))
      await nextTick()
      expect(surroundingsLink.classList.contains('nav-active')).toBe(true)
      expect(overviewLink.classList.contains('nav-active')).toBe(false)

      Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 })
      window.dispatchEvent(new Event('scroll'))
      await nextTick()
      expect(navigation.querySelector('.nav-active')).toBeNull()

      Object.defineProperty(window, 'scrollY', { configurable: true, value: 100 })
      positions.ueberblick = { top: 500, bottom: 900 }
      positions.umgebung = { top: 1000, bottom: 1800 }
      window.dispatchEvent(new Event('scroll'))
      await nextTick()
      expect(navigation.querySelector('.nav-active')).toBeNull()
    } finally {
      boundsSpy.mockRestore()
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: originalInnerHeight })
      Object.defineProperty(window, 'scrollY', originalScrollY)
    }
  })

  it('keeps the clicked section highlighted during navigation and resumes tracking manual scrolls', async () => {
    const originalScrollY = Object.getOwnPropertyDescriptor(window, 'scrollY')!
    const boundsSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.classList.contains('site-header')) return new DOMRect(0, 0, 500, 82)
      if (this.id === 'ueberblick') return new DOMRect(0, 100, 500, 1100)
      if (this.id === 'umgebung') return new DOMRect(0, 300, 500, 800)
      return new DOMRect()
    })

    try {
      Object.defineProperty(window, 'scrollY', { configurable: true, value: 100 })
      mountApp()
      await settle()
      vi.useFakeTimers()
      const overviewLink = root.querySelector<HTMLAnchorElement>('a[href="#ueberblick"]')!
      const surroundingsLink = root.querySelector<HTMLAnchorElement>('a[href="#umgebung"]')!
      expect(surroundingsLink.classList.contains('nav-active')).toBe(true)

      overviewLink.click()
      window.dispatchEvent(new Event('scroll'))
      await nextTick()
      expect(overviewLink.classList.contains('nav-active')).toBe(true)
      expect(surroundingsLink.classList.contains('nav-active')).toBe(false)

      vi.advanceTimersByTime(150)
      await nextTick()
      expect(overviewLink.classList.contains('nav-active')).toBe(true)

      window.dispatchEvent(new Event('scroll'))
      await nextTick()
      expect(surroundingsLink.classList.contains('nav-active')).toBe(true)

      overviewLink.click()
      window.dispatchEvent(new Event('wheel'))
      window.dispatchEvent(new Event('scroll'))
      await nextTick()
      expect(surroundingsLink.classList.contains('nav-active')).toBe(true)

      overviewLink.click()
      surroundingsLink.click()
      await nextTick()
      expect(surroundingsLink.classList.contains('nav-active')).toBe(true)
      expect(overviewLink.classList.contains('nav-active')).toBe(false)

      Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 })
      window.dispatchEvent(new Event('scroll'))
      await nextTick()
      expect(root.querySelector('#main-navigation .nav-active')).toBeNull()
    } finally {
      vi.useRealTimers()
      boundsSpy.mockRestore()
      Object.defineProperty(window, 'scrollY', originalScrollY)
    }
  })

  it('links the header to the overview and surroundings and toggles the mobile menu', async () => {
    mountApp()
    await settle()

    const navigation = root.querySelector<HTMLElement>('#main-navigation')
    expect(navigation?.querySelector('a[href="#ueberblick"]')?.textContent).toBe('Überblick')
    expect(navigation?.querySelector('a[href="#umgebung"]')?.textContent).toBe('Umgebung')
    expect(root.querySelector('#ueberblick')).not.toBeNull()
    expect(root.querySelector('#umgebung')).not.toBeNull()

    const menuButton = root.querySelector<HTMLButtonElement>('.menu-button')!
    menuButton.click()
    await nextTick()
    expect(menuButton.getAttribute('aria-expanded')).toBe('true')
    expect(menuButton.getAttribute('aria-label')).toBe('Menü schließen')
    expect(navigation?.classList.contains('mobile-menu-open')).toBe(true)

    navigation?.querySelector<HTMLAnchorElement>('a[href="#umgebung"]')?.click()
    await nextTick()
    expect(menuButton.getAttribute('aria-expanded')).toBe('false')
    expect(menuButton.getAttribute('aria-label')).toBe('Menü öffnen')
    expect(navigation?.classList.contains('mobile-menu-open')).toBe(false)
  })

  it('shows the current package version in the footer', async () => {
    mountApp()
    await settle()
    expect(root.querySelector('footer')?.textContent).toContain(`Version ${version}`)
  })

  it('reports an unavailable warning service rather than showing an all-clear', async () => {
    fetchMock.mockImplementation(async (url: string) => url.includes('service=warnings')
      ? { ok: false }
      : { ok: true, json: async () => ({ value: 100, timestamp: '2026-12-09T12:00:00Z' }) })
    mountApp()
    await settle()
    expect(root.textContent).toContain('Warnungen gerade nicht abrufbar. Bitte direkt beim DWD prüfen.')
    expect(root.textContent).not.toContain('keine DWD-Warnung')
  })

  it('shows a green all-clear state and requests general Cologne warnings without a location', async () => {
    mountApp()
    await settle()

    expect(root.querySelector('.warning-strip')?.classList.contains('warning-clear')).toBe(true)
    expect(root.querySelector('.warning-clear-symbol')).not.toBeNull()
    expect(root.querySelector('.warning-alert')).toBeNull()
    const request = fetchMock.mock.calls.find(([url]) => url.includes('service=warnings'))
    expect(JSON.parse(String(request?.[1].body))).toEqual({})
    expect(root.textContent).toContain('Keine DWD-Warnungen gemeldet.')
    expect(root.querySelector<HTMLAnchorElement>('.warning-strip a')?.href).toBe(
      'https://www.wettergefahren.de/warnungen/warnsituation.html?ort=K%C3%B6ln-Innenstadt',
    )
  })

  it('links weather and water source attributions to their source pages', async () => {
    localStorage.setItem(storageKey, JSON.stringify({
      location: {
        label: 'Raderthalgürtel 6d', lat: 50.90432, lon: 6.9532822, street: 'Raderthalgürtel',
        district: 'Raderthal', number: '6', addition: 'd',
      },
      wasteStreet: null, wasteStreetManual: false, radius: 500, theme: 'system',
    }))
    mountApp()
    await settle()

    expect(root.querySelector<HTMLAnchorElement>('.weather-card .card-footnote a')?.getAttribute('href')).toBe(
      'https://www.dwd.de/DE/leistungen/nwv_icon/nwv_icon.html',
    )
    expect(root.querySelector<HTMLAnchorElement>('.weather-card .card-footnote a:nth-of-type(2)')?.getAttribute('href')).toBe(
      'https://open-meteo.com/en/docs',
    )
    expect(root.querySelector<HTMLAnchorElement>('.water-card .card-footnote a')?.getAttribute('href')).toBe(
      'https://www.pegelonline.wsv.de/webservices/rest-api/v2/stations/K%C3%96LN/W/currentmeasurement.json',
    )
    const poolNote = root.querySelector('.pool-card .card-footnote')
    const poolLink = root.querySelector('.pool-card .card-link')
    expect(poolNote?.nextElementSibling).toBe(poolLink)
    for (const link of root.querySelectorAll<HTMLAnchorElement>('a[href^="https://"]')) {
      expect(link.target).toBe('_blank')
      expect(link.querySelector('.external-link-icon')).not.toBeNull()
    }
  })

  it('shows a rain icon when the current weather code reports rain', async () => {
    const originalFetch = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation(async (url: string, options: RequestInit) => {
      if (!url.includes('service=weather')) return originalFetch(url, options)
      return {
        ok: true,
        json: async () => ({
          current: {
            time: '2026-12-09T12:00', temperature_2m: 5, apparent_temperature: 5,
            weather_code: 61, wind_speed_10m: 10,
          },
          daily: { precipitation_probability_max: [80] },
        }),
      }
    })
    localStorage.setItem(storageKey, JSON.stringify({
      location: {
        label: 'Raderthalgürtel 6d', lat: 50.90432, lon: 6.9532822, street: 'Raderthalgürtel',
        district: 'Raderthal', number: '6', addition: 'd',
      },
      wasteStreet: null, wasteStreetManual: false, radius: 500, theme: 'system',
    }))
    mountApp()
    await settle()

    expect(root.querySelector('.weather-description')?.textContent).toBe('Regen')
    expect(root.querySelector('.weather-main .lucide-cloud-rain')).not.toBeNull()
    expect(root.querySelector('.weather-main')?.classList.contains('weather-rain')).toBe(true)
  })

  it('shows active warnings in their severity color and requests warnings for the selected address', async () => {
    const originalFetch = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation(async (url: string, options: RequestInit) => url.includes('service=warnings')
      ? {
          ok: true,
          json: async () => ({
            warnings: [{ headline: 'Amtliche Unwetterwarnung', severity: 'Severe', onset: '', expires: '' }],
            updated: '2026-12-09T12:00:00Z',
          }),
        }
      : originalFetch(url, options))
    localStorage.setItem(storageKey, JSON.stringify({
      location: {
        label: 'Raderthalgürtel 10', lat: 50.95, lon: 6.95, street: 'Raderthalgürtel',
        district: 'Raderthal', number: '10', addition: '',
      },
      wasteStreet: null, wasteStreetManual: false, radius: 500, theme: 'system',
    }))
    mountApp()
    await settle()

    expect(root.querySelector('.warning-strip')?.classList.contains('warning-severe')).toBe(true)
    expect(root.querySelector('.warning-alert')).not.toBeNull()
    expect(root.querySelector('.warning-clear-symbol')).toBeNull()
    const request = fetchMock.mock.calls.find(([url]) => url.includes('service=warnings'))
    expect(JSON.parse(String(request?.[1].body))).toEqual({ lat: 50.95, lon: 6.95 })
    expect(root.textContent).toContain('Wetterwarnungen für Raderthalgürtel 10')
    expect(root.querySelector<HTMLAnchorElement>('.warning-strip a')?.href).toBe(
      'https://www.wettergefahren.de/warnungen/warnsituation.html?ort=K%C3%B6ln-Rodenkirchen',
    )
  })

  it('offers map selection when the address service fails and rejects points outside Cologne', async () => {
    mountApp()
    button('Mein Veedel entdecken').click()
    await nextTick()
    input('#location-query', 'Marienhof 1')
    root.querySelector<HTMLFormElement>('.location-search')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(root.textContent).toContain('Die Adresssuche ist gerade nicht erreichbar.')

    button('Standort auf der Karte wählen').click()
    await nextTick()
    button('Kartenpunkt außerhalb').click()
    await nextTick()
    expect(root.textContent).toContain('Bitte wähle einen Standort innerhalb von Köln.')
    expect(localStorage.getItem(storageKey)).toBeNull()

    button('Kartenpunkt in Köln').click()
    await settle()
    expect(root.textContent).toContain('Gewählter Kartenpunkt')
    expect(root.textContent).toContain('Bitte wähle deine Abfuhradresse aus.')
    expect(JSON.parse(localStorage.getItem(storageKey)!).location).toMatchObject({ lat: 50.90432, lon: 6.9532822, street: '' })
  })

  it('shows an accessible loading indicator until the address search finishes', async () => {
    const originalFetch = fetchMock.getMockImplementation()!
    let finishSearch!: (value: { ok: boolean; json: () => Promise<unknown> }) => void
    fetchMock.mockImplementation((url, options) => url.includes('service=geocode')
      ? new Promise(resolve => { finishSearch = resolve })
      : originalFetch(url, options))

    mountApp()
    button('Mein Veedel entdecken').click()
    await nextTick()
    input('#location-query', 'Marienhof 1')
    root.querySelector<HTMLFormElement>('.location-search')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await nextTick()

    const status = root.querySelector<HTMLElement>('.location-modal [role="status"]')!
    expect(status.textContent).toContain('Standort wird gesucht')
    expect(status.textContent).toContain('Das kann einen Moment dauern.')
    expect(status.querySelector('.spinning')).not.toBeNull()
    expect(button('Suchen').disabled).toBe(true)

    finishSearch({ ok: true, json: async () => ({ features: [] }) })
    await settle()
    expect(status.textContent).not.toContain('Standort wird gesucht')
    expect(root.textContent).toContain('Keine passende Adresse in Köln gefunden.')
    expect(button('Suchen').disabled).toBe(false)
  })

  it('allows a separate AWB address when the selected address has no collection dates', async () => {
    localStorage.setItem(storageKey, JSON.stringify({
      location: { label: 'Raderthalgürtel 1', lat: 50.90432, lon: 6.9532822, street: 'Raderthalgürtel', number: '1', addition: '' },
      wasteStreet: null, radius: 500, theme: 'light',
    }))
    mountApp()
    await settle()
    expect(root.textContent).toContain('keine kommenden Termine geliefert')

    button('Adresse ändern').click()
    await nextTick()
    input('.waste-form input[placeholder="Straße"]', 'Marienhof')
    root.querySelector<HTMLFormElement>('.waste-form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    button('Marienhof 1').click()
    await settle()

    expect(root.textContent).toContain('Restmüll')
    expect(JSON.parse(localStorage.getItem(storageKey)!).wasteStreet.street_code).toBe('2133')
    expect(fetchMock).toHaveBeenCalledWith('/api/index.php?service=waste', expect.objectContaining({
      body: JSON.stringify({ streetCode: '2133', buildingNumber: '1' }),
    }))
  })

  it('migrates an existing affected location to Marienhof and keeps an explicit alternative on reload', async () => {
    localStorage.setItem(storageKey, JSON.stringify({
      location: { label: 'Raderthalgürtel 6d', lat: 50.90432, lon: 6.9532822, street: 'Raderthalgürtel', number: '6', addition: 'd' },
      wasteStreet: address('Raderthalgürtel', '2577'), radius: 500, theme: 'light',
    }))
    mountApp()
    await settle()

    expect(fetchMock).toHaveBeenCalledWith('/api/index.php?service=streets', expect.objectContaining({
      body: JSON.stringify({ street: 'Marienhof', number: '1', addition: '' }),
    }))
    expect(fetchMock).toHaveBeenCalledWith('/api/index.php?service=waste', expect.objectContaining({
      body: JSON.stringify({ streetCode: '2133', buildingNumber: '1' }),
    }))
    expect(root.querySelector('.waste-card')?.textContent).toContain('Für deinen Standort wird automatisch der Müllkalender von Marienhof 1 verwendet.')
    expect(root.querySelector('.waste-card')?.textContent).toContain('Restmüll')
    expect(JSON.parse(localStorage.getItem(storageKey)!).location.label).toBe('Raderthalgürtel 6d')

    button('Adresse ändern').click()
    await nextTick()
    input('.waste-form input[placeholder="Straße"]', 'Raderthalgürtel')
    root.querySelector<HTMLFormElement>('.waste-form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    button('Raderthalgürtel 1').click()
    await settle()
    expect(root.querySelector('.waste-card')?.textContent).not.toContain('automatisch der Müllkalender')
    expect(JSON.parse(localStorage.getItem(storageKey)!).wasteStreetManual).toBe(true)

    app?.unmount()
    app = undefined
    fetchMock.mockClear()
    mountApp()
    await settle()
    expect(fetchMock).toHaveBeenCalledWith('/api/index.php?service=waste', expect.objectContaining({
      body: JSON.stringify({ streetCode: '2577', buildingNumber: '1' }),
    }))
    expect(fetchMock.mock.calls.some(([url]) => url.includes('service=streets'))).toBe(false)
  })

  it('automatically selects the Marienhof calendar for a newly chosen Leichweg address', async () => {
    const originalFetch = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((url, options) => url.includes('service=geocode')
      ? Promise.resolve({ ok: true, json: async () => ({
        features: [{ geometry: { coordinates: [6.9532822, 50.90432] }, properties: { street: 'Leichweg', housenumber: '5' } }],
      }) })
      : originalFetch(url, options))

    mountApp()
    button('Mein Veedel entdecken').click()
    await nextTick()
    input('#location-query', 'Leichweg 5')
    root.querySelector<HTMLFormElement>('.location-search')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    button('Leichweg 5').click()
    await settle()

    expect(root.querySelector('.waste-card')?.textContent).toContain('automatisch der Müllkalender von Marienhof 1')
    expect(JSON.parse(localStorage.getItem(storageKey)!)).toMatchObject({
      location: { street: 'Leichweg', number: '5' },
      wasteStreet: { street_code: '2133', building_number: '1' },
    })
  })

  it('reports an unsuccessful automatic Marienhof lookup rather than showing an unrelated calendar', async () => {
    localStorage.setItem(storageKey, JSON.stringify({
      location: { label: 'Leichweg 3', lat: 50.90432, lon: 6.9532822, street: 'Leichweg', number: '3', addition: '' },
      wasteStreet: null, radius: 500, theme: 'light',
    }))
    const originalFetch = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((url, options) => url.includes('service=streets')
      ? Promise.resolve({ ok: false })
      : originalFetch(url, options))
    mountApp()
    await settle()
    expect(root.querySelector('.waste-card')?.textContent).toContain('Die AWB-Adresssuche ist gerade nicht verfügbar.')
    expect(fetchMock.mock.calls.some(([url]) => url.includes('service=waste'))).toBe(false)
  })

  it('ignores a late weather response after the location is removed', async () => {
    const originalFetch = fetchMock.getMockImplementation()!
    let resolveWeather!: (value: { ok: boolean; json: () => Promise<unknown> }) => void
    fetchMock.mockImplementation((url: string, options: RequestInit) => url.includes('service=weather')
      ? new Promise<{ ok: boolean; json: () => Promise<unknown> }>(resolve => { resolveWeather = resolve })
      : originalFetch(url, options))

    mountApp()
    button('Mein Veedel entdecken').click()
    await nextTick()
    button('Standort auf der Karte wählen').click()
    await nextTick()
    button('Kartenpunkt in Köln').click()
    await settle()
    button('Gewählter Kartenpunkt').click()
    await nextTick()
    button('Gespeicherten Standort und Abfuhradresse entfernen').click()
    await settle()

    resolveWeather({
      ok: true,
      json: async () => ({
        current: { time: '2026-12-09T12:00', temperature_2m: 42, weather_code: 0, wind_speed_10m: 10 },
        daily: { precipitation_probability_max: [20] },
      }),
    })
    await settle()
    expect(root.querySelector('.weather-card')?.textContent).toContain('Wähle deinen Standort')
    expect(root.querySelector('.weather-card')?.textContent).not.toContain('42')
    expect(JSON.parse(localStorage.getItem(storageKey)!).location).toBeNull()
  })
})
