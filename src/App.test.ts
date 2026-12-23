// @vitest-environment jsdom
import { createApp, nextTick } from 'vue'
import type { App as VueApp } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { version } from '../package.json'
import App from './App.vue'

declare const jsdom: { window: { localStorage: Storage } }

vi.mock('./components/DeferredMapPanel.vue', async () => {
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
const gpsPosition = (latitude: number, longitude: number): GeolocationPosition => ({
  coords: {
    latitude, longitude, accuracy: 10, altitude: null, altitudeAccuracy: null, heading: null, speed: null,
    toJSON: () => ({}),
  },
  timestamp: Date.now(),
  toJSON: () => ({}),
})
const reverseFeature = (street: string, housenumber = '') => ({
  geometry: { coordinates: [6.96, 50.938] }, properties: { street, housenumber },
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
        daily: { precipitation_probability_max: [20], sunrise: ['2026-12-09T08:23'], sunset: ['2026-12-09T16:25'] },
      }; break
      case 'pool': response = { date: '2026-12-09', hours: [] }; break
      case 'mobility': response = { providers: [], vehicles: [] }; break
      case 'transit': response = {
        bus: [
          { type: 'bus', stopName: 'Leichweg', line: '134', direction: 'Chorweiler', departure: '2026-12-09T12:05:00', countdown: 5, delay: 2, distanceMeters: 296 },
          { type: 'bus', stopName: 'Leichweg', line: '130', direction: 'Sülz', departure: '2026-12-09T12:12:00', countdown: 12, delay: 0, distanceMeters: 296 },
        ],
        tram: [
          { type: 'tram', stopName: 'Zollstock Südfriedhof', line: '12', direction: 'Merkenich', departure: '2026-12-09T12:08:00', countdown: 8, delay: 0, distanceMeters: 723 },
        ],
        updated: '2026-12-09T12:00:00Z',
      }; break
      case 'geocode': return { ok: false }
      case 'reverse': response = { features: [] }; break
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
  vi.unstubAllEnvs()
})

describe('dashboard interactions', () => {
  it('follows system theme changes and resets a manual choice on the next change', () => {
    let systemDark = false
    const listeners = new Set<() => void>()
    const media = {
      get matches() { return systemDark },
      addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    }
    vi.stubGlobal('matchMedia', vi.fn(() => media))
    mountApp()
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    root.querySelector<HTMLButtonElement>('.theme-button')!.click()
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(JSON.parse(localStorage.getItem(storageKey)!).theme).toBe('dark')

    systemDark = true
    listeners.forEach(listener => listener())
    expect(JSON.parse(localStorage.getItem(storageKey)!).theme).toBe('system')
    systemDark = false
    listeners.forEach(listener => listener())
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    systemDark = true
    listeners.forEach(listener => listener())
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    app?.unmount()
    app = undefined
    expect(listeners.size).toBe(0)
  })

  it.each([
    { saved: { theme: 'dark', themeSystemDark: false }, systemDark: false, expectedDark: true },
    { saved: { theme: 'light', themeSystemDark: false }, systemDark: true, expectedDark: true },
    { saved: { theme: 'light' }, systemDark: true, expectedDark: true },
  ])('restores a manual theme only while the recorded system theme is unchanged', ({ saved, systemDark, expectedDark }) => {
    localStorage.setItem(storageKey, JSON.stringify(saved))
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: systemDark, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    })))
    mountApp()
    expect(document.documentElement.classList.contains('dark')).toBe(expectedDark)
    expect(JSON.parse(localStorage.getItem(storageKey)!).theme).toBe(
      saved.themeSystemDark === systemDark ? saved.theme : 'system',
    )
  })

  it('uses the same wordmark in the header and footer without a header icon or tagline', () => {
    mountApp()
    const header = root.querySelector('.site-header .brand')
    const footer = root.querySelector('.site-footer strong')
    expect(header?.textContent?.trim()).toBe('veedels.wächter')
    expect(footer?.textContent?.trim()).toBe('veedels.wächter')
    expect(header?.querySelector('.wordmark-accent')?.textContent).toBe('.wächter')
    expect(footer?.querySelector('.wordmark-accent')?.textContent).toBe('.wächter')
    expect(header?.querySelector('svg')).toBeNull()
  })

  it('links to both legal pages without asking crawlers to follow the links', () => {
    mountApp()
    const links = [...root.querySelectorAll<HTMLAnchorElement>('.footer-links a')]
    expect(links.map(link => [link.textContent, link.getAttribute('href'), link.rel])).toEqual([
      ['Datenschutz', '/datenschutz/', 'nofollow'],
      ['Impressum', '/impressum/', 'nofollow'],
    ])
    const footerNavigation = root.querySelector('.footer-navigation')
    expect(footerNavigation?.querySelector('a[href="#dashboard"]')?.textContent).toContain('Nach oben')
  })

  it('uses one descriptive heading for each dashboard card', async () => {
    mountApp()
    await settle()
    const cards = [...root.querySelectorAll('.dashboard-card')]
    expect(cards.map(card => [...card.querySelectorAll('h3')].map(heading => heading.textContent))).toEqual([
      ['Wetter'], ['Rheinpegel'], ['Schwimmbad'], ['Müllabfuhr'],
    ])
  })

  it('places DWD warnings in the weather card between weather details and model links', async () => {
    localStorage.setItem(storageKey, JSON.stringify({
      location: {
        label: 'Zollstock', lat: 50.9, lon: 6.95, street: 'Marienhof',
        district: 'Zollstock', number: '1', addition: '',
      },
      wasteStreet: address('Marienhof', '2133'), wasteStreetManual: true,
    }))
    mountApp()
    await settle()
    const card = root.querySelector('.weather-card')!
    const warning = card.querySelector('.warning-strip')!
    const details = card.querySelector('.weather-details')!
    const sources = card.querySelector('.card-footnote')!
    expect(warning).not.toBeNull()
    expect(details).not.toBeNull()
    expect(details.compareDocumentPosition(warning) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(warning.compareDocumentPosition(sources) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(root.querySelector('#umgebung')?.previousElementSibling?.classList.contains('veedel-highlights')).toBe(true)
  })

  it('shows two departures per page with direction, minutes and delay', async () => {
    localStorage.setItem(storageKey, JSON.stringify({
      location: {
        label: 'Raderthalgürtel 6d',
        lat: 50.90432,
        lon: 6.9532822,
        street: 'Raderthalgürtel',
        district: 'Raderthal',
        number: '6',
        addition: 'd',
      },
    }))
    mountApp()
    await settle()
    const card = [...root.querySelectorAll('.veedel-highlight')].find((item) =>
      item.querySelector('h3')?.textContent?.trim() === 'Nächste Abfahrten'
    )!
    expect(card.querySelectorAll('.transit-departure-page')).toHaveLength(2)
    expect(card.querySelectorAll('.transit-departure-page')[0]?.querySelectorAll('.transit-departure')).toHaveLength(2)
    expect(card.querySelector('.transit-departure')?.textContent).toContain('Bus 134')
    expect(card.querySelector('.transit-departure')?.textContent).toContain('nach Chorweiler')
    expect(card.querySelector('.transit-departure')?.textContent).toContain('in 5 Min.')
    expect(card.querySelector('.transit-departure')?.textContent).toContain('+2 Min.')
    expect(card.querySelector('.transit-departure')?.textContent).not.toContain('m Luftlinie')
    expect(card.querySelector('.transit-departure')?.textContent).not.toContain('Köln')
  })

  it('limits departures to 60 minutes and five pages', async () => {
    const originalFetch = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation(async (url: string, options: RequestInit) => {
      if (new URL(url, 'http://localhost').searchParams.get('service') === 'transit') {
        return {
          ok: true,
          json: async () => ({
            bus: Array.from({ length: 12 }, (_, index) => ({
              type: 'bus',
              stopName: `Haltestelle ${index + 1}`,
              line: String(index + 1),
              direction: 'Köln',
              departure: '2026-12-09T12:00:00',
              countdown: index + 1,
              delay: 0,
              distanceMeters: 296,
            })),
            tram: [{
              type: 'tram',
              stopName: 'Späte Haltestelle',
              line: '18',
              direction: 'Bonn',
              departure: '2026-12-09T13:00:00',
              countdown: 61,
              delay: 0,
              distanceMeters: 296,
            }],
          }),
        }
      }
      return originalFetch(url, options)
    })

    localStorage.setItem(storageKey, JSON.stringify({
      location: {
        label: 'Raderthalgürtel 6d',
        lat: 50.90432,
        lon: 6.9532822,
        street: 'Raderthalgürtel',
        district: 'Raderthal',
        number: '6',
        addition: 'd',
      },
    }))
    mountApp()
    await settle()
    const card = [...root.querySelectorAll('.veedel-highlight')].find((item) =>
      item.querySelector('h3')?.textContent?.trim() === 'Nächste Abfahrten'
    )!
    expect(card.querySelectorAll('.transit-departure-page')).toHaveLength(5)
    expect(card.querySelectorAll('.transit-departure')).toHaveLength(10)
    expect(card.textContent).not.toContain('Späte Haltestelle')
  })

  it('shows local highlights and links to the official reporting, transit, and event pages', async () => {
    mountApp()
    await settle()
    expect(root.querySelector('#ueberblick .dashboard-heading .eyebrow')?.textContent?.trim()).toBe('DEIN VEEDEL')
    expect(root.querySelector('#ueberblick .dashboard-heading p')?.textContent?.trim()).toBe('Alles rund um dein Veedel.')
    expect(root.querySelector('.veedel-highlights .eyebrow')?.textContent?.trim()).toBe('IN KÖLN')
    expect(root.querySelector('#veedel-highlights-title')?.textContent?.trim()).toBe('Termine und Hinweise.')
    expect(root.querySelector('.veedel-highlights .section-heading p')?.textContent?.trim()).toBe(
      'Termine, Meldungen und aktuelle Hinweise für Köln.',
    )
    expect(root.querySelector('.events-icon .lucide-ticket')).not.toBeNull()
    expect([...root.querySelectorAll('.veedel-highlight h3')].map(heading => heading.textContent?.trim())).toEqual([
      'KölnTag',
      'Karneval',
      'Veranstaltungen',
      'Etwas melden',
      'Störungen & Baustellen',
      'Nächste Abfahrten',
    ])
    expect(root.querySelector('.veedel-highlight .cologne-tag-icon')?.parentElement?.parentElement?.textContent).toContain(
      'Freier Eintritt in die Sonderausstellungen und Ständigen Sammlungen der städtischen Museen für alle Kölner*innen.',
    )
    const links = [...root.querySelectorAll<HTMLAnchorElement>('.veedel-highlights a')]
    expect(links.map(link => link.href)).toEqual([
      'https://www.museen.koeln/besuchen/programm/koelntag',
      'https://www.stadt-koeln.de/leben-in-koeln/freizeit-natur-sport/karneval/termine-der-karnevalssession',
      'https://www.koeln.de/veranstaltungen/',
      'https://sags-uns.stadt-koeln.de/report',
      'https://www.kvb.koeln/fahrtinfo/betriebslage/bahn/',
      'https://www.kvb.koeln/fahrtinfo/betriebslage/bus/',
      'https://www.kvb.koeln/fahrtinfo/baustellen/index.html',
      'https://www.kvb.koeln/fahrtinfo/fahrplanauskunft/index.html',
    ])
    expect(root.querySelector('.veedel-highlights')?.textContent).toMatch(/Noch \d+ Tage bis Weiberfastnacht/)
    expect(root.querySelector('.veedel-highlights')?.textContent).toContain(
      'Wähle deinen Standort, damit lokale Veranstaltungen angezeigt werden können.',
    )
  })

  it('shows Zollstock events and source links at the Raderthalgürtel address without route details', async () => {
    localStorage.setItem(storageKey, JSON.stringify({
      location: {
        label: 'Raderthalgürtel 6d',
        lat: 50.90432,
        lon: 6.9532822,
        street: 'Raderthalgürtel',
        district: 'Raderthal',
        number: '6',
        addition: 'd',
      },
    }))
    mountApp()
    await settle()

    const carnivalCard = [...root.querySelectorAll('.veedel-highlight')].find((card) =>
      card.querySelector('h3')?.textContent?.trim() === 'Karneval'
    )
    expect(carnivalCard?.textContent).toContain('Zollstock und Raderthal')
    expect(carnivalCard?.textContent).toContain('Zollstocker Dienstagszug')
    expect(carnivalCard?.textContent).not.toContain('Kölner Geisterzug')
    expect(carnivalCard?.textContent).toContain('9. Februar 2027')
    expect(carnivalCard?.textContent).not.toContain('Derkumer Straße')
    expect(carnivalCard?.textContent).not.toContain('Route Stand')
    expect(carnivalCard?.querySelector('a[href="https://freundedeszollstockerdienstagszugs.de/"]')).not.toBeNull()
    const routeLink = carnivalCard?.querySelector<HTMLAnchorElement>('a[href^="https://www.koeln.de/karneval/umzuege/"]')
    expect(routeLink?.textContent).toContain('Zugweg')
    expect(routeLink?.textContent).not.toContain('Routenquelle')
    expect(carnivalCard?.querySelector('.veedel-boundary-attribution')).toBeNull()

    const eventsCard = [...root.querySelectorAll('.veedel-highlight')].find((card) =>
      card.querySelector('h3')?.textContent?.trim() === 'Veranstaltungen'
    )
    expect(eventsCard?.textContent).toContain('Kölner Geisterzug')
    expect(eventsCard?.textContent).toContain('30. Januar 2027 · 19:00 Uhr')
    expect(eventsCard?.querySelector('a[href="https://www.geisterzug.de/geisterzug/"]')).not.toBeNull()
    expect(eventsCard?.querySelector('a[href="https://www.ksta.de/koeln/rodenkirchen/zollstock/koelner-geisterzug-2027-route-durch-zollstock-und-suedstadt-1445625"]')).not.toBeNull()
    expect(eventsCard?.textContent).not.toContain('Hofflohmärkte in Bayenthal & Raderberg')
    expect(eventsCard?.textContent).toContain('Hofflohmärkte in Zollstock')
    expect(eventsCard?.textContent).not.toContain('Hofflohmärkte in Sülz')
    expect(eventsCard?.querySelector('a[href="https://www.koeln.de/event/hofflohmaerkte-in-zollstock/"]')).not.toBeNull()
  })

  it('shows an active Christmas market and its full date range for a nearby address', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-17T12:00:00+01:00'))
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        location: {
          label: 'Raderthalgürtel 6d',
          lat: 50.90432,
          lon: 6.9532822,
          street: 'Raderthalgürtel',
          district: 'Raderthal',
          number: '6',
          addition: 'd',
        },
      }))
      mountApp()
      await vi.advanceTimersByTimeAsync(0)
      await nextTick()

      const eventsCard = [...root.querySelectorAll('.veedel-highlight')].find((card) =>
        card.querySelector('h3')?.textContent?.trim() === 'Veranstaltungen'
      )
      expect(eventsCard?.textContent).toContain('VeedelsAdvent Zollstock')
      expect(eventsCard?.textContent).toContain('18. November – 23. Dezember 2026')
      expect(eventsCard?.querySelector('a[href="https://www.koeln.de/weihnachten/weihnachtsmaerkte-koeln/weihnachtsmaerkte-koelner-stadtteile/"]')).not.toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows events in Veedel and date order with page indicators', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-17T12:00:00+01:00'))
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        location: {
          label: 'Severinstraße 14',
          lat: 50.9226442,
          lon: 6.9593052,
          street: 'Severinstraße',
          district: 'Altstadt-Süd',
          number: '14',
          addition: '',
        },
      }))
      mountApp()
      await vi.advanceTimersByTimeAsync(0)
      await nextTick()

      const eventsCard = [...root.querySelectorAll('.veedel-highlight')].find((card) =>
        card.querySelector('h3')?.textContent?.trim() === 'Veranstaltungen'
      )
      const pages = [...eventsCard!.querySelectorAll('.veedel-event-page')]
      const dots = [...eventsCard!.querySelectorAll('.veedel-event-page-dots button')]
      expect(pages.length).toBeGreaterThan(1)
      expect(pages.length).toBeLessThanOrEqual(5)
      expect(dots).toHaveLength(pages.length)
      expect(eventsCard?.textContent).toContain('Straßenfeste, Hofflohmärkte, Weihnachtsmärkte und weitere Veranstaltungen.')
      const eventItems = [...eventsCard!.querySelectorAll('.veedel-event-list li')]
      const harborMarket = eventItems.find((item) => item.querySelector('strong')?.textContent === 'Hafen-Weihnachtsmarkt am Schokoladenmuseum')
      expect(harborMarket?.querySelector('span')?.textContent).toMatch(/^13\. November 2026 – 3\. Januar 2027 · .+ entfernt$/)
      const fleaMarket = eventItems.find((item) => item.querySelector('strong')?.textContent === 'Hofflohmärkte in Altstadt Süd (Pantaleons- & Severinsviertel)')
      expect(fleaMarket?.querySelector('span')?.textContent).toBe('22. Mai 2027 · 10:00 Uhr')
      const groupLabels = eventsCard!.querySelectorAll('.veedel-event-group-label')
      expect(groupLabels).toHaveLength(1)
      expect(groupLabels[0]?.textContent).toBe('Termine aus anderen Veedeln')
      expect(harborMarket?.querySelector('.veedel-event-group-label')).toBeNull()
      expect(groupLabels[0]?.closest('li')?.querySelector('strong')?.textContent).toBe('Kleinster Weihnachtsmarkt der Stadt')
      expect(eventsCard?.textContent).not.toContain('Nikolausdorf am Rudolfplatz')
      const neighboringMarket = eventItems.find((item) => item.querySelector('strong')?.textContent === 'Kleinster Weihnachtsmarkt der Stadt')
      expect(neighboringMarket?.querySelector('.veedel-event-group-label')).not.toBeNull()
      expect(eventsCard?.textContent).not.toContain('Anderes Veedel:')
      expect(eventsCard?.querySelector('.veedel-event-pages')?.getAttribute('tabindex')).toBe('0')
    } finally {
      vi.useRealTimers()
    }
  })

  it('navigates event pages with vertical mouse-wheel and touch gestures', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-17T12:00:00+01:00'))
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        location: {
          label: 'Severinstraße 14',
          lat: 50.9226442,
          lon: 6.9593052,
          street: 'Severinstraße',
          district: 'Altstadt-Süd',
          number: '14',
          addition: '',
        },
      }))
      mountApp()
      await vi.advanceTimersByTimeAsync(0)
      await nextTick()

      const eventsCard = [...root.querySelectorAll('.veedel-highlight')].find((card) =>
        card.querySelector('h3')?.textContent?.trim() === 'Veranstaltungen'
      )!
      const carousel = eventsCard.querySelector<HTMLDivElement>('.veedel-event-pages')!
      const dots = [...eventsCard.querySelectorAll('.veedel-event-page-dots button')]
      Object.defineProperty(carousel, 'scrollTo', {
        configurable: true,
        value: vi.fn((options: ScrollToOptions) => { carousel.scrollLeft = options.left ?? 0 }),
      })

      const wheelDown = new WheelEvent('wheel', { deltaY: 100, cancelable: true })
      carousel.dispatchEvent(wheelDown)
      expect(wheelDown.defaultPrevented).toBe(true)
      await nextTick()
      expect(dots[1]?.getAttribute('aria-current')).toBe('page')

      const wheelUp = new WheelEvent('wheel', { deltaY: -100, cancelable: true })
      carousel.dispatchEvent(wheelUp)
      expect(wheelUp.defaultPrevented).toBe(true)
      await nextTick()
      expect(dots[0]?.getAttribute('aria-current')).toBe('page')

      const touchEvent = (type: string, clientY: number) => {
        const event = new Event(type, { bubbles: true, cancelable: true })
        Object.defineProperty(event, 'changedTouches', { value: [{ clientX: 50, clientY }] })
        return event
      }
      carousel.dispatchEvent(touchEvent('touchstart', 100))
      const swipeUp = touchEvent('touchmove', 45)
      carousel.dispatchEvent(swipeUp)
      carousel.dispatchEvent(touchEvent('touchend', 45))
      expect(swipeUp.defaultPrevented).toBe(true)
      await nextTick()
      expect(dots[1]?.getAttribute('aria-current')).toBe('page')

      carousel.dispatchEvent(touchEvent('touchstart', 45))
      const swipeDown = touchEvent('touchmove', 100)
      carousel.dispatchEvent(swipeDown)
      carousel.dispatchEvent(touchEvent('touchend', 100))
      expect(swipeDown.defaultPrevented).toBe(true)
      await nextTick()
      expect(dots[0]?.getAttribute('aria-current')).toBe('page')
    } finally {
      vi.useRealTimers()
    }
  })

  it('visually separates the no-upcoming-events message from the description', async () => {
    localStorage.setItem(storageKey, JSON.stringify({
      location: {
        label: 'Zündorf',
        lat: 50.86,
        lon: 7.05,
        street: '',
        district: 'Zündorf',
        number: '1',
        addition: '',
      },
    }))
    mountApp()
    await settle()

    const eventsCard = [...root.querySelectorAll('.veedel-highlight')].find((card) =>
      card.querySelector('h3')?.textContent?.trim() === 'Veranstaltungen'
    )
    const emptyState = eventsCard?.querySelector('.veedel-event-empty-state[role="status"]')
    expect(emptyState?.textContent).toContain('Für deine Umgebung sind noch keine kommenden Veranstaltungen eingetragen.')
    expect(emptyState?.previousElementSibling?.textContent).toContain('Straßenfeste, Hofflohmärkte, Weihnachtsmärkte und weitere Veranstaltungen.')
  })

  it.each([
    { previous: 99, label: 'Pegel steigt', icon: 'arrow-up' },
    { previous: 101, label: 'Pegel fällt', icon: 'arrow-down' },
    { previous: 100, label: 'Pegel gleichbleibend', icon: 'arrow-right' },
  ])('shows $label compared with the latest preceding measurement', async ({ previous, label, icon }) => {
    const originalFetch = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((url, options) => url.includes('service=water')
      ? Promise.resolve({ ok: true, json: async () => ({
          value: 100, timestamp: '2026-12-09T12:00:00Z',
          history: [
            { value: previous, timestamp: '2026-12-09T11:45:00Z' },
            { value: 999, timestamp: '2026-12-09T11:30:00Z' },
            { value: 999, timestamp: '2026-12-09T12:00:00Z' },
          ],
        }) })
      : originalFetch(url, options))
    mountApp()
    await settle()
    expect(root.querySelector(`.water-trend[aria-label="${label}"] .lucide-${icon}`)).not.toBeNull()
    expect(root.querySelector('.water-description')?.textContent).toContain('Trend zur vorherigen Messung')
  })

  it.each([
    { history: null },
    { history: [] },
    { history: [{ value: 99, timestamp: '2026-12-09T10:59:00Z' }] },
    { history: [{ value: 99, timestamp: '2026-12-09T12:15:00Z' }] },
  ])('shows an unavailable trend when no recent preceding measurement exists', async ({ history }) => {
    const originalFetch = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((url, options) => url.includes('service=water')
      ? Promise.resolve({ ok: true, json: async () => ({ value: 100, timestamp: '2026-12-09T12:00:00Z', history }) })
      : originalFetch(url, options))
    mountApp()
    await settle()
    expect(root.querySelector('.water-value')?.textContent).toContain('100')
    expect(root.querySelector('.water-trend')).toBeNull()
    expect(root.querySelector('.water-description')?.textContent).toContain('Trend nicht verfügbar')
  })

  it('explains why the water trend is unavailable when the history feed fails', async () => {
    const originalFetch = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((url, options) => url.includes('service=water')
      ? Promise.resolve({
          ok: true,
          json: async () => ({
            value: 100,
            timestamp: '2026-12-09T12:00:00Z',
            history: null,
            historyError: 'upstream_unavailable',
          }),
        })
      : originalFetch(url, options))
    mountApp()
    await settle()

    expect(root.querySelector('.water-description')?.textContent).toContain(
      'Trend nicht verfügbar: Datenquelle momentan nicht erreichbar (möglicher Ausfall).'
    )
  })

  it('refreshes the overview without reloading sharing data and shows the completed retrieval time', async () => {
    localStorage.setItem(storageKey, JSON.stringify({
      location: { label: 'Köln', lat: 50.94, lon: 6.96, street: 'Marienhof', number: '1', addition: '' },
      wasteStreet: address('Marienhof', '2133'), wasteStreetManual: true,
    }))
    mountApp()
    await settle()
    expect(root.querySelector('.overview-time')?.textContent).toMatch(/Datenstand:\s*\d{2}:\d{2} Uhr/)
    const originalFetch = fetchMock.getMockImplementation()!
    let resolveWater!: (value: { ok: boolean; json: () => Promise<unknown> }) => void
    fetchMock.mockClear()
    fetchMock.mockImplementation((url, options) => url.includes('service=water')
      ? new Promise(resolve => { resolveWater = resolve })
      : originalFetch(url, options))

    const refresh = root.querySelector<HTMLButtonElement>('button[aria-label="Übersicht aktualisieren"]')!
    refresh.click()
    await settle()
    expect(refresh.disabled).toBe(true)
    expect(root.querySelector('.overview-time')?.textContent).toContain('wird aktualisiert')
    const services = fetchMock.mock.calls.map(([url]) => new URL(url, 'http://localhost').searchParams.get('service'))
    expect(services.sort()).toEqual(['pool', 'transit', 'warnings', 'waste', 'water', 'weather'])

    resolveWater({ ok: true, json: async () => ({ value: 123, timestamp: '2026-12-09T12:00:00Z' }) })
    await settle()
    expect(refresh.disabled).toBe(false)
    expect(root.querySelector('.water-value')?.textContent).toContain('123')
    expect(root.querySelector('.overview-time')?.textContent).toMatch(/Datenstand:\s*\d{2}:\d{2} Uhr/)
  })

  it('refreshes location-independent data and marks failed updates incomplete', async () => {
    mountApp()
    await settle()
    const originalFetch = fetchMock.getMockImplementation()!
    fetchMock.mockClear()
    fetchMock.mockImplementation((url, options) => url.includes('service=water')
      ? Promise.resolve({ ok: false })
      : originalFetch(url, options))

    root.querySelector<HTMLButtonElement>('button[aria-label="Übersicht aktualisieren"]')!.click()
    await settle()
    const services = fetchMock.mock.calls.map(([url]) => new URL(url, 'http://localhost').searchParams.get('service'))
    expect(services.sort()).toEqual(['warnings', 'water'])
    expect(root.querySelector('.overview-time')?.textContent).toContain('Datenstand: unvollständig')
    expect(root.querySelector('.water-card')?.textContent).toContain('Pegelstand gerade nicht verfügbar')
  })

  it('keeps the retrieval time unchanged until the overview is refreshed', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-10T12:00:00Z'))
    try {
      mountApp()
      await vi.advanceTimersByTimeAsync(0)
      expect(root.querySelector('.overview-time')?.textContent).toContain('13:00 Uhr')
      await vi.advanceTimersByTimeAsync(5 * 60000)
      expect(root.querySelector('.overview-time')?.textContent).toContain('13:00 Uhr')
      root.querySelector<HTMLButtonElement>('button[aria-label="Übersicht aktualisieren"]')!.click()
      await vi.advanceTimersByTimeAsync(0)
      expect(root.querySelector('.overview-time')?.textContent).toContain('13:05 Uhr')
    } finally {
      app?.unmount()
      app = undefined
      vi.useRealTimers()
    }
  })

  it('preserves an in-progress waste address edit during an overview refresh', async () => {
    localStorage.setItem(storageKey, JSON.stringify({
      location: { label: 'Köln', lat: 50.94, lon: 6.96, street: 'Marienhof', number: '1', addition: '' },
      wasteStreet: address('Marienhof', '2133'), wasteStreetManual: true,
    }))
    mountApp()
    await settle()
    button('Adresse ändern').click()
    await nextTick()
    input('.waste-form input[placeholder="Straße"]', 'Andere Straße')
    fetchMock.mockClear()
    root.querySelector<HTMLButtonElement>('button[aria-label="Übersicht aktualisieren"]')!.click()
    await settle()
    expect(root.querySelector<HTMLInputElement>('.waste-form input[placeholder="Straße"]')?.value).toBe('Andere Straße')
    expect(fetchMock.mock.calls.some(([url]) => url.includes('service=waste'))).toBe(true)
    expect(root.querySelector('.overview-time')?.textContent).toMatch(/Datenstand:\s*\d{2}:\d{2} Uhr/)
  })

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
      termine: { top: 1200, bottom: 1500 },
      umgebung: { top: 1600, bottom: 2200 },
    }
    const boundsSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.classList.contains('site-header')) return new DOMRect(0, 0, 500, 82)
      const bounds =
        this.id === 'ueberblick' ? positions.ueberblick
          : this.id === 'termine' ? positions.termine
            : this.id === 'umgebung' ? positions.umgebung : null
      return bounds ? new DOMRect(0, bounds.top, 500, bounds.bottom - bounds.top) : new DOMRect()
    })

    try {
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: 900 })
      mountApp()
      await settle()

      const navigation = root.querySelector<HTMLElement>('#main-navigation')!
      const overviewLink = navigation.querySelector<HTMLAnchorElement>('a[href="#ueberblick"]')!
      const eventsLink = navigation.querySelector<HTMLAnchorElement>('a[href="#termine"]')!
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
      positions.termine = { top: 157.72, bottom: 718.3 }
      positions.umgebung = { top: 900, bottom: 1500 }
      window.dispatchEvent(new Event('scroll'))
      await nextTick()
      expect(eventsLink.classList.contains('nav-active')).toBe(true)
      expect(overviewLink.classList.contains('nav-active')).toBe(false)

      positions.termine = { top: -900, bottom: 157.72 }
      positions.umgebung = { top: 157.72, bottom: 718.3 }
      window.dispatchEvent(new Event('scroll'))
      await nextTick()
      expect(surroundingsLink.classList.contains('nav-active')).toBe(true)
      expect(eventsLink.classList.contains('nav-active')).toBe(false)

      Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 })
      window.dispatchEvent(new Event('scroll'))
      await nextTick()
      expect(navigation.querySelector('.nav-active')).toBeNull()

      Object.defineProperty(window, 'scrollY', { configurable: true, value: 100 })
      positions.ueberblick = { top: 500, bottom: 900 }
      positions.termine = { top: 950, bottom: 980 }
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
      if (this.id === 'termine') return new DOMRect(0, 200, 500, 100)
      if (this.id === 'umgebung') return new DOMRect(0, 300, 500, 800)
      return new DOMRect()
    })

    try {
      Object.defineProperty(window, 'scrollY', { configurable: true, value: 100 })
      mountApp()
      await settle()
      vi.useFakeTimers()
      const overviewLink = root.querySelector<HTMLAnchorElement>('a[href="#ueberblick"]')!
      const eventsLink = root.querySelector<HTMLAnchorElement>('a[href="#termine"]')!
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

      eventsLink.click()
      await nextTick()
      expect(eventsLink.classList.contains('nav-active')).toBe(true)
      expect(surroundingsLink.classList.contains('nav-active')).toBe(false)
      vi.advanceTimersByTime(150)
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

  it('links the header to all dashboard sections and toggles the mobile menu', async () => {
    mountApp()
    await settle()

    const navigation = root.querySelector<HTMLElement>('#main-navigation')
    expect(navigation?.querySelector('a[href="#ueberblick"]')?.textContent).toBe('Überblick')
    expect(navigation?.querySelector('a[href="#termine"]')?.textContent).toBe('Termine')
    expect(navigation?.querySelector('a[href="#umgebung"]')?.textContent).toBe('Umgebung')
    expect(root.querySelector('#ueberblick')).not.toBeNull()
    expect(root.querySelector('#termine')).not.toBeNull()
    expect(root.querySelector('#umgebung')).not.toBeNull()

    const menuButton = root.querySelector<HTMLButtonElement>('.menu-button')!
    menuButton.click()
    await nextTick()
    expect(menuButton.getAttribute('aria-expanded')).toBe('true')
    expect(menuButton.getAttribute('aria-label')).toBe('Menü schließen')
    expect(navigation?.classList.contains('mobile-menu-open')).toBe(true)

    navigation?.querySelector<HTMLAnchorElement>('a[href="#termine"]')?.click()
    await nextTick()
    expect(menuButton.getAttribute('aria-expanded')).toBe('false')
    expect(menuButton.getAttribute('aria-label')).toBe('Menü öffnen')
    expect(navigation?.classList.contains('mobile-menu-open')).toBe(false)
  })

  it('shows the final version in the production footer', async () => {
    vi.stubEnv('MODE', 'production')
    mountApp()
    await settle()
    expect(root.querySelector('footer')?.textContent).toContain(`Version ${version}`)
    expect(root.querySelector('footer')?.textContent).not.toContain(`Version ${version}-rc`)
  })

  it('shows the release candidate version in the development footer', async () => {
    vi.stubEnv('MODE', 'development')
    mountApp()
    await settle()
    expect(root.querySelector('footer')?.textContent).toContain(`Version ${version}-rc`)
  })

  it('reports an unavailable warning service rather than showing an all-clear', async () => {
    fetchMock.mockImplementation(async (url: string) => url.includes('service=warnings')
      ? { ok: false, json: async () => ({ error: { code: 'upstream_unavailable' } }) }
      : { ok: true, json: async () => ({ value: 100, timestamp: '2026-12-09T12:00:00Z' }) })
    mountApp()
    await settle()
    const warning = root.querySelector('.warning-strip')?.textContent ?? ''
    expect(warning).toContain('Warnungen gerade nicht abrufbar')
    expect(warning).toContain('DWD-Warnungen: Datenquelle momentan nicht erreichbar (möglicher Ausfall).')
    expect(warning).toContain('Bitte direkt beim DWD prüfen.')
    expect(warning).not.toContain('Keine Wetterwarnung')
  })

  it('shows a green all-clear state and requests general Cologne warnings without a location', async () => {
    mountApp()
    await settle()

    expect(root.querySelector('.warning-strip')?.classList.contains('warning-clear')).toBe(true)
    expect(root.querySelector('.warning-clear-symbol')).not.toBeNull()
    expect(root.querySelector('.warning-alert')).toBeNull()
    const request = fetchMock.mock.calls.find(([url]) => url.includes('service=warnings'))
    expect(JSON.parse(String(request?.[1].body))).toEqual({})
    const warning = root.querySelector('.warning-strip')?.textContent ?? ''
    expect(warning).toContain('Keine Wetterwarnung')
    expect(warning).not.toContain('Wetterwarnungen für')
    expect(warning).not.toContain('Stand 09.12.')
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
      'https://www.dwd.de/DE/forschung/wettervorhersage/num_modellierung/01_num_vorhersagemodelle/icon_beschreibung.html',
    )
    expect(root.querySelector<HTMLAnchorElement>('.weather-card .card-footnote a:nth-of-type(2)')?.getAttribute('href')).toBe(
      'https://open-meteo.com/en/docs',
    )
    expect(root.querySelector<HTMLAnchorElement>('.water-card .card-footnote a')?.getAttribute('href')).toBe(
      'https://www.pegelonline.wsv.de/gast/stammdaten?pegelnr=2730010',
    )
    expect(root.querySelector('.weather-card .card-footnote')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('DWD-Modell via Open-Meteo')
    expect(root.querySelector('.water-card .card-footnote')?.textContent?.trim()).toBe('PEGELONLINE')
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
          daily: { precipitation_probability_max: [80], sunrise: ['2026-12-09T08:23'], sunset: ['2026-12-09T16:25'] },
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
    expect(root.querySelector('.weather-icon .lucide-cloud')).not.toBeNull()
    await settle()

    expect(root.querySelector('.weather-description')?.textContent).toBe('Regen')
    expect(root.querySelector('.weather-main .lucide-cloud-rain')).not.toBeNull()
    expect(root.querySelector('.weather-main')?.classList.contains('weather-rain')).toBe(true)
    expect(root.querySelector('.weather-icon .lucide-cloud')).not.toBeNull()
  })

  it.each([
    { code: 0, night: 'moon', day: 'sun' },
    { code: 2, night: 'cloud-moon', day: 'cloud-sun' },
  ])('switches weather icons at sunrise and sunset for weather code $code', async ({ code, night, day }) => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-10T07:22:00Z'))
    const originalFetch = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation(async (url, options) => url.includes('service=weather')
      ? {
          ok: true,
          json: async () => ({
            current: { time: '2026-12-10T08:15', temperature_2m: 5, weather_code: code, wind_speed_10m: 10 },
            daily: {
              precipitation_probability_max: [20, 20],
              sunrise: ['2026-12-10T08:23', '2026-12-11T08:24'],
              sunset: ['2026-12-10T16:25', '2026-12-11T16:25'],
            },
          }),
        }
      : originalFetch(url, options))
    localStorage.setItem(storageKey, JSON.stringify({
      location: { label: 'Köln', lat: 50.94, lon: 6.96, street: '', number: '', addition: '' },
    }))
    try {
      mountApp()
      await vi.advanceTimersByTimeAsync(0)
      expect(root.querySelector(`.weather-main .lucide-${night}`)).not.toBeNull()
      expect(root.querySelector('.weather-icon .lucide-cloud')).not.toBeNull()
      await vi.advanceTimersByTimeAsync(60000)
      expect(root.querySelector(`.weather-main .lucide-${day}`)).not.toBeNull()
      expect(root.querySelector('.weather-icon .lucide-cloud')).not.toBeNull()
      vi.setSystemTime(new Date('2026-12-10T15:24:00Z'))
      await vi.advanceTimersByTimeAsync(60000)
      expect(root.querySelector(`.weather-main .lucide-${night}`)).not.toBeNull()
      vi.setSystemTime(new Date('2026-12-11T07:23:00Z'))
      await vi.advanceTimersByTimeAsync(60000)
      expect(root.querySelector(`.weather-main .lucide-${day}`)).not.toBeNull()
    } finally {
      app?.unmount()
      app = undefined
      vi.useRealTimers()
    }
  })

  it('uses a neutral weather icon when sunrise and sunset are missing', async () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const originalFetch = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation(async (url, options) => url.includes('service=weather')
      ? {
          ok: true,
          json: async () => ({
            current: { time: '2026-12-10T22:00', temperature_2m: 5, weather_code: 2, wind_speed_10m: 10 },
            daily: { precipitation_probability_max: [20] },
          }),
        }
      : originalFetch(url, options))
    localStorage.setItem(storageKey, JSON.stringify({
      location: { label: 'Köln', lat: 50.94, lon: 6.96, street: '', number: '', addition: '' },
    }))
    try {
      mountApp()
      await settle()
      expect(root.querySelector('.weather-main .lucide-cloud')).not.toBeNull()
      expect(warning).toHaveBeenCalledWith('Sonnenauf- und -untergang sind nicht verfügbar.')
    } finally {
      warning.mockRestore()
    }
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
    const warning = root.querySelector('.warning-strip')?.textContent ?? ''
    expect(warning).toContain('Wetterwarnung liegt vor')
    expect(warning).toContain('Amtliche Unwetterwarnung')
    expect(warning).not.toContain('Raderthalgürtel 10')
    expect(warning).not.toContain('Stand 09.12.')
    expect(root.querySelector<HTMLAnchorElement>('.warning-strip a')?.href).toBe(
      'https://www.wettergefahren.de/warnungen/warnsituation.html?ort=K%C3%B6ln-Rodenkirchen',
    )
  })

  it('prioritizes address search results with house numbers while keeping their original order', async () => {
    const originalFetch = fetchMock.getMockImplementation()!
    const feature = (properties: object, coordinates = [6.9532822, 50.90432]) => ({
      geometry: { coordinates }, properties,
    })
    fetchMock.mockImplementation((url, options) => url.includes('service=geocode')
      ? Promise.resolve({ ok: true, json: async () => ({
        features: [
          feature({ street: 'Leichweg' }),
          feature({ street: 'Leichweg', housenumber: '5' }),
          feature({ street: 'Leichweg', housenumber: '3a' }),
          feature({ street: 'Marienhof' }),
          feature({ street: 'Leichweg', housenumber: '7' }, [7.0982, 50.7374]),
        ],
      }) })
      : originalFetch(url, options))

    mountApp()
    button('Mein Veedel entdecken').click()
    await nextTick()
    input('#location-query', 'Leichweg')
    root.querySelector<HTMLFormElement>('.location-search')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect([...root.querySelectorAll('.search-results button')].map(item => item.textContent?.trim())).toEqual([
      'Leichweg 5, Zollstock', 'Leichweg 3a, Zollstock', 'Leichweg, Zollstock', 'Marienhof, Zollstock',
    ])
    button('Leichweg 3a').click()
    await settle()
    expect(JSON.parse(localStorage.getItem(storageKey)!).location).toMatchObject({
      street: 'Leichweg', number: '3', addition: 'a',
    })
  })

  it('shows the Veedel to distinguish identical street addresses in different parts of Cologne', async () => {
    const originalFetch = fetchMock.getMockImplementation()!
    const features = [
      {
        geometry: { coordinates: [7.0894316, 50.8795738] },
        properties: { street: 'Severinstraße', housenumber: '14', district: 'Urbach' },
      },
      {
        geometry: { coordinates: [6.9593052, 50.9226442] },
        properties: { street: 'Severinstraße', housenumber: '14', district: 'Altstadt-Süd' },
      },
    ]
    fetchMock.mockImplementation((url, options) => url.includes('service=geocode')
      ? Promise.resolve({ ok: true, json: async () => ({ features }) })
      : originalFetch(url, options))
    localStorage.setItem(storageKey, JSON.stringify({
      location: {
        label: 'Severinstraße 14', lat: 50.9226442, lon: 6.9593052,
        street: 'Severinstraße', district: 'Altstadt-Süd', number: '14', addition: '',
      },
      wasteStreet: {
        ...address('Severinstr.', '9999'),
        user_building_number: '14',
        district: 'Altstadt-Süd',
      },
      wasteStreetManual: true,
    }))

    mountApp()
    await settle()
    expect(root.querySelector('.header-location')?.textContent).toContain('Severinstraße 14, Altstadt-Süd')
    root.querySelector<HTMLButtonElement>('.header-location')!.click()
    await nextTick()
    expect([...root.querySelectorAll('.saved-addresses dd')].map((item) => item.textContent?.trim())).toEqual([
      'Severinstraße 14, Altstadt-Süd',
      'Severinstr. 14, Altstadt-Süd',
    ])

    input('#location-query', 'Severinstraße 14')
    root.querySelector<HTMLFormElement>('.location-search')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect([...root.querySelectorAll('.search-results button')].map((item) => item.textContent?.trim())).toEqual([
      'Severinstraße 14, Urbach',
      'Severinstraße 14, Altstadt-Süd',
    ])
  })

  it('retries GPS and reverse geocoding with a fresh position when no house number is found', async () => {
    const getCurrentPosition = vi.fn()
      .mockImplementationOnce((success: PositionCallback) => success(gpsPosition(50.938, 6.96)))
      .mockImplementationOnce((success: PositionCallback) => success(gpsPosition(50.939, 6.961)))
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } })
    const originalFetch = fetchMock.getMockImplementation()!
    const reverse = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ features: [reverseFeature('Straße')] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({
        features: [reverseFeature('Andere Straße'), reverseFeature('Straße', '6d')],
      }) })
    fetchMock.mockImplementation((url, options) => url.includes('service=reverse') ? reverse(url, options) : originalFetch(url, options))

    mountApp()
    button('Mein Veedel entdecken').click()
    await nextTick()
    button('Aktuellen Standort verwenden').click()
    await settle()

    expect(getCurrentPosition).toHaveBeenCalledTimes(2)
    expect(getCurrentPosition.mock.calls.map(call => call[2].maximumAge)).toEqual([60000, 0])
    expect(reverse.mock.calls.map(call => JSON.parse(String(call[1].body)))).toEqual([
      { lat: 50.938, lon: 6.96 }, { lat: 50.939, lon: 6.961 },
    ])
    expect([...root.querySelectorAll('.search-results button')].map(item => item.textContent?.trim())).toEqual([
      'Straße 6d, Altstadt-Nord', 'Andere Straße, Altstadt-Nord',
    ])
    expect(localStorage.getItem(storageKey)).toBeNull()
    button('Straße 6d').click()
    await settle()
    expect(JSON.parse(localStorage.getItem(storageKey)!).location).toMatchObject({
      lat: 50.939, lon: 6.961, street: 'Straße', number: '6', addition: 'd',
    })
  })

  it('prioritizes a house number from the first reverse lookup without retrying GPS', async () => {
    const getCurrentPosition = vi.fn((success: PositionCallback) => success(gpsPosition(50.938, 6.96)))
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } })
    const originalFetch = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((url, options) => url.includes('service=reverse')
      ? Promise.resolve({ ok: true, json: async () => ({
        features: [reverseFeature('Andere Straße'), reverseFeature('Straße', '1'), reverseFeature('Straße')],
      }) })
      : originalFetch(url, options))

    mountApp()
    button('Mein Veedel entdecken').click()
    await nextTick()
    button('Aktuellen Standort verwenden').click()
    await settle()
    expect(getCurrentPosition).toHaveBeenCalledTimes(1)
    expect([...root.querySelectorAll('.search-results button')].map(item => item.textContent?.trim())).toEqual([
      'Straße 1, Altstadt-Nord', 'Andere Straße, Altstadt-Nord', 'Straße, Altstadt-Nord',
    ])
    expect(localStorage.getItem(storageKey)).toBeNull()
  })

  it('reports a missing house number when a fresh GPS request returns the same position', async () => {
    const getCurrentPosition = vi.fn((success: PositionCallback) => success(gpsPosition(50.938, 6.96)))
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } })
    const originalFetch = fetchMock.getMockImplementation()!
    const reverse = vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ features: [reverseFeature('Straße'), reverseFeature('Weg')] }),
    })
    fetchMock.mockImplementation((url, options) => url.includes('service=reverse') ? reverse(url, options) : originalFetch(url, options))

    mountApp()
    button('Mein Veedel entdecken').click()
    await nextTick()
    button('Aktuellen Standort verwenden').click()
    await settle()

    expect(getCurrentPosition).toHaveBeenCalledTimes(2)
    expect(reverse.mock.calls.map(call => JSON.parse(String(call[1].body)))).toEqual([
      { lat: 50.938, lon: 6.96 }, { lat: 50.938, lon: 6.96 },
    ])
    expect([...root.querySelectorAll('.search-results button')].map(item => item.textContent?.trim())).toEqual([
      'Straße, Altstadt-Nord', 'Weg, Altstadt-Nord',
    ])
    expect(root.textContent).toContain('Keine Hausnummer gefunden.')
    expect(localStorage.getItem(storageKey)).toBeNull()
  })

  it.each(['gps', 'reverse', 'empty'])('keeps initial suggestions when the retry returns %s', async (failure) => {
    const getCurrentPosition = vi.fn()
      .mockImplementationOnce((success: PositionCallback) => success(gpsPosition(50.938, 6.96)))
      .mockImplementationOnce((success: PositionCallback, error: PositionErrorCallback) => {
        if (failure === 'gps') error({ code: 3, message: 'timeout', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 })
        else success(gpsPosition(50.939, 6.961))
      })
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } })
    const originalFetch = fetchMock.getMockImplementation()!
    const reverse = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ features: [reverseFeature('Straße')] }) })
      .mockResolvedValueOnce(failure === 'reverse'
        ? { ok: false }
        : { ok: true, json: async () => ({ features: [] }) })
    fetchMock.mockImplementation((url, options) => url.includes('service=reverse') ? reverse(url, options) : originalFetch(url, options))

    mountApp()
    button('Mein Veedel entdecken').click()
    await nextTick()
    button('Aktuellen Standort verwenden').click()
    await settle()
    expect(button('Straße')).toBeTruthy()
    expect(root.textContent).toContain(failure === 'empty' ? 'Keine Hausnummer gefunden.' : 'Die erneute Standort- oder Adresssuche ist fehlgeschlagen.')
    expect(localStorage.getItem(storageKey)).toBeNull()
    button('Straße').click()
    await settle()
    expect(JSON.parse(localStorage.getItem(storageKey)!).location).toMatchObject({ lat: 50.938, lon: 6.96 })
  })

  it('offers the GPS point when neither reverse lookup finds an address', async () => {
    const getCurrentPosition = vi.fn()
      .mockImplementationOnce((success: PositionCallback) => success(gpsPosition(50.938, 6.96)))
      .mockImplementationOnce((success: PositionCallback) => success(gpsPosition(50.939, 6.961)))
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } })
    const originalFetch = fetchMock.getMockImplementation()!
    const reverse = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ features: [] }) })
    fetchMock.mockImplementation((url, options) => url.includes('service=reverse') ? reverse(url, options) : originalFetch(url, options))

    mountApp()
    button('Mein Veedel entdecken').click()
    await nextTick()
    button('Aktuellen Standort verwenden').click()
    await settle()
    expect(reverse).toHaveBeenCalledTimes(2)
    expect(button('Mein aktueller Standort')).toBeTruthy()
    expect(root.textContent).toContain('Keine Adresse gefunden.')
    expect(localStorage.getItem(storageKey)).toBeNull()
    button('Mein aktueller Standort').click()
    await settle()
    expect(JSON.parse(localStorage.getItem(storageKey)!).location).toMatchObject({ lat: 50.939, lon: 6.961 })
  })

  it('ignores a pending GPS retry after closing the location dialog', async () => {
    let finishRetry!: PositionCallback
    const getCurrentPosition = vi.fn()
      .mockImplementationOnce((success: PositionCallback) => success(gpsPosition(50.938, 6.96)))
      .mockImplementationOnce((success: PositionCallback) => { finishRetry = success })
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } })
    const originalFetch = fetchMock.getMockImplementation()!
    const reverse = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ features: [reverseFeature('Straße')] }) })
    fetchMock.mockImplementation((url, options) => url.includes('service=reverse') ? reverse(url, options) : originalFetch(url, options))

    mountApp()
    button('Mein Veedel entdecken').click()
    await nextTick()
    button('Aktuellen Standort verwenden').click()
    await settle()
    root.querySelector<HTMLButtonElement>('.modal-close')!.click()
    button('Mein Veedel entdecken').click()
    await nextTick()
    finishRetry(gpsPosition(50.939, 6.961))
    await settle()
    expect(reverse).toHaveBeenCalledTimes(1)
    expect(root.querySelector('.search-results')).toBeNull()
    expect(button('Suchen').disabled).toBe(false)
  })

  it('offers map selection when the address service fails and rejects points outside Cologne', async () => {
    mountApp()
    button('Mein Veedel entdecken').click()
    await nextTick()
    expect(root.querySelector('.saved-addresses')).toBeNull()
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
    button('Gewählter Kartenpunkt').click()
    await nextTick()
    expect([...root.querySelectorAll('.saved-addresses dd')].map(item => item.textContent?.trim())).toEqual([
      'Gewählter Kartenpunkt, Zollstock',
    ])
  })

  it('uses the reverse-geocoded street as the label for a map-selected location', async () => {
    const originalFetch = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((url, options) => url.includes('service=reverse')
      ? Promise.resolve({
          ok: true,
          json: async () => ({
            features: [
              {
                geometry: { coordinates: [6.9533, 50.90438] },
                properties: { street: 'Oscar-Abisch-Weg', housenumber: '15', district: 'Elsdorf' },
              },
              {
                geometry: { coordinates: [6.9532822, 50.90432] },
                properties: { name: 'Frankfurter Straße', type: 'street', osm_key: 'highway', district: 'Elsdorf' },
              },
              {
                geometry: { coordinates: [6.95331, 50.90435] },
                properties: { street: 'Frankfurter Straße', housenumber: '24', district: 'Elsdorf' },
              },
              {
                geometry: { coordinates: [6.95333, 50.90436] },
                properties: { name: 'Oscar-Abisch-Weg', type: 'street', osm_key: 'highway', district: 'Elsdorf' },
              },
            ],
          }),
        })
      : originalFetch(url, options))

    mountApp()
    button('Mein Veedel entdecken').click()
    await nextTick()
    button('Standort auf der Karte wählen').click()
    await nextTick()
    button('Kartenpunkt in Köln').click()
    await settle()

    expect(root.textContent).toContain('Frankfurter Straße 24')
    expect(root.textContent).not.toContain('Oscar-Abisch-Weg')
    expect(root.textContent).not.toContain('Gewählter Kartenpunkt')
    expect(JSON.parse(localStorage.getItem(storageKey)!).location).toMatchObject({
      label: 'Frankfurter Straße 24',
      street: 'Frankfurter Straße',
      lat: 50.90432,
      lon: 6.9532822,
      number: '24',
    })
    expect(fetchMock.mock.calls.some(([url, options]) =>
      url.includes('service=streets') &&
      JSON.stringify(JSON.parse(String(options.body))) === JSON.stringify({
        street: 'Frankfurter Straße',
        number: '24',
        addition: '',
      })
    )).toBe(true)
  })

  it('shows a reverse-geocoding error and keeps map selection active when lookup fails', async () => {
    const originalFetch = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((url, options) => url.includes('service=reverse')
      ? Promise.resolve({ ok: false })
      : originalFetch(url, options))

    mountApp()
    button('Mein Veedel entdecken').click()
    await nextTick()
    button('Standort auf der Karte wählen').click()
    await nextTick()
    button('Kartenpunkt in Köln').click()
    await settle()

    expect(root.textContent).toContain('Die Straße konnte nicht ermittelt werden.')
    expect(localStorage.getItem(storageKey)).toBeNull()
  })

  it('shows the current location and separate waste address and clears both', async () => {
    localStorage.setItem(storageKey, JSON.stringify({
      location: { label: 'Raderthalgürtel 6d', lat: 50.90432, lon: 6.9532822, street: 'Raderthalgürtel', number: '6', addition: 'd' },
      wasteStreet: address('Marienhof', '2133'), wasteStreetManual: true, radius: 500, theme: 'system',
    }))
    mountApp()
    await settle()
    button('Raderthalgürtel 6d').click()
    await nextTick()
    expect([...root.querySelectorAll('.saved-addresses dd')].map(item => item.textContent?.trim())).toEqual([
      'Raderthalgürtel 6d, Zollstock', 'Marienhof 1, Zollstock',
    ])
    button('Gespeicherten Standort und Abfuhradresse entfernen').click()
    await nextTick()
    expect(JSON.parse(localStorage.getItem(storageKey)!)).toMatchObject({ location: null, wasteStreet: null })
    button('Mein Veedel entdecken').click()
    await nextTick()
    expect(root.querySelector('.saved-addresses')).toBeNull()
    expect(root.querySelector('.clear-location')).toBeNull()
  })

  it.each([
    { number: ' 6 D ', expected: false },
    { number: '6e', expected: true },
  ])('shows the waste address only when the house number differs: $number', async ({ number, expected }) => {
    localStorage.setItem(storageKey, JSON.stringify({
      location: { label: 'Raderthalgürtel 6d', lat: 50.90432, lon: 6.9532822, street: 'Raderthalgürtel', number: '6', addition: 'd' },
      wasteStreet: { ...address('  RADERTHALGÜRTEL  ', '2577'), user_building_number: number },
      wasteStreetManual: true, radius: 500, theme: 'system',
    }))
    mountApp()
    await settle()
    button('Raderthalgürtel 6d').click()
    await nextTick()
    const addresses = root.querySelector('.saved-addresses')!
    expect(addresses.textContent?.includes('Abfuhradresse')).toBe(expected)
  })

  it('shows a selected waste address when the location has no street address', async () => {
    localStorage.setItem(storageKey, JSON.stringify({
      location: { label: 'Gewählter Kartenpunkt', lat: 50.90432, lon: 6.9532822, street: '', number: '', addition: '' },
      wasteStreet: address('Marienhof', '2133'), wasteStreetManual: true, radius: 500, theme: 'system',
    }))
    mountApp()
    await settle()
    button('Gewählter Kartenpunkt').click()
    await nextTick()
    expect(root.querySelector('.saved-addresses')?.textContent).toContain('Marienhof 1')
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

  it('explains why an individual AWB calendar year is unavailable', async () => {
    localStorage.setItem(storageKey, JSON.stringify({
      location: { label: 'Raderthalgürtel 1', lat: 50.90432, lon: 6.9532822, street: 'Raderthalgürtel', number: '1', addition: '' },
      wasteStreet: address('Marienhof', '2133'), wasteStreetManual: true, radius: 500, theme: 'light',
    }))
    const originalFetch = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((url, options) => url.includes('service=waste')
      ? Promise.resolve({
          ok: true,
          json: async () => ({
            data: [],
            unavailableYears: [2027],
            unavailableYearReasons: [{ year: 2027, reason: 'upstream_server_error' }],
          }),
        })
      : originalFetch(url, options))

    mountApp()
    await settle()

    expect(root.querySelector('.waste-card')?.textContent).toContain(
      'Abfuhrtermine teilweise nicht verfügbar (2027: Datenquelle meldet einen Serverfehler (möglicher Ausfall).)'
    )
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
        daily: { precipitation_probability_max: [20], sunrise: ['2026-12-09T08:23'], sunset: ['2026-12-09T16:25'] },
      }),
    })
    await settle()
    expect(root.querySelector('.weather-card')?.textContent).toContain('Wähle deinen Standort')
    expect(root.querySelector('.weather-card')?.textContent).not.toContain('42')
    expect(JSON.parse(localStorage.getItem(storageKey)!).location).toBeNull()
  })
})
