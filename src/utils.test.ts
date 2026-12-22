import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, carnivalInfo, closestPool, daysUntilCologneDate, dwdWarningsUrl, inCologne, locationDisplayLabel, locationFromFeature, locationFromMapFeatures, neighborhoodsNearLocation, nextCologneTag, nextWasteEvents, usesMarienhofWasteCalendar, wasteStreetDisplayLabel } from './utils'
import { ApiError, apiErrorMessage } from './services/api'
import type { Location } from './types'
import { neighborhoodsForLocation, upcomingVeedelEventsForLocation, veedelEventsForLocation } from './utils/veedel-events'
import { veedelEvents } from './data/veedel-events'

describe('Cologne location handling', () => {
  it('uses the city boundary rather than a bounding box', () => {
    expect(inCologne(50.90432, 6.9532822)).toBe(true)
    expect(inCologne(50.83, 6.77)).toBe(false)
    expect(inCologne(50.7374, 7.0982)).toBe(false)
  })

  it('extracts a house number addition and rejects results outside Cologne', () => {
    const feature = {
      geometry: { coordinates: [6.9532822, 50.90432] as [number, number] },
      properties: { street: 'Marienhof', housenumber: '1a' },
    }
    expect(locationFromFeature(feature)).toMatchObject({ street: 'Marienhof', number: '1', addition: 'a' })
    expect(locationFromFeature({ ...feature, geometry: { coordinates: [7.0982, 50.7374] } })).toBeNull()
  })

  it('uses the district when a location has no address and rejects invalid coordinates', () => {
    const feature = { geometry: { coordinates: [6.9532822, 50.90432] as [number, number] }, properties: { district: 'Zollstock' } }
    expect(locationFromFeature(feature)).toMatchObject({ label: 'Zollstock', street: '', district: 'Zollstock', number: '', addition: '' })
    expect(locationFromFeature({ ...feature, geometry: { coordinates: [NaN, 50.90432] } })).toBeNull()
  })

  it('adds the matching Veedel to location and waste-address labels', () => {
    const location: Location = {
      label: 'Severinstraße 14',
      lat: 50.9226442,
      lon: 6.9593052,
      street: 'Severinstraße',
      district: 'Altstadt-Süd',
      number: '14',
      addition: '',
    }

    expect(locationDisplayLabel(location)).toBe('Severinstraße 14, Altstadt-Süd')
    expect(wasteStreetDisplayLabel({
      user_street_name: 'Severinstr.',
      user_building_number: '14',
      district: 'Altstadt-Süd',
    })).toBe('Severinstr. 14, Altstadt-Süd')
  })

  it('prefers the closest mapped road over a nearby house on another street', () => {
    const location = locationFromMapFeatures([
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
    ], 50.90432, 6.9532822)

    expect(location).toEqual({
      label: 'Frankfurter Straße 24',
      lat: 50.90432,
      lon: 6.9532822,
      street: 'Frankfurter Straße',
      district: 'Elsdorf',
      number: '24',
      addition: '',
    })
  })

  it('links to the matching DWD Cologne region or Innenstadt when no location is selected', () => {
    expect(dwdWarningsUrl(null)).toBe(
      'https://www.wettergefahren.de/warnungen/warnsituation.html?ort=K%C3%B6ln-Innenstadt',
    )
    expect(dwdWarningsUrl({ district: 'Raderthal', street: 'Raderthalgürtel' })).toBe(
      'https://www.wettergefahren.de/warnungen/warnsituation.html?ort=K%C3%B6ln-Rodenkirchen',
    )
    expect(dwdWarningsUrl({ district: 'unbekannt', street: '' })).toBe(
      'https://www.wettergefahren.de/warnungen/warnsituation.html',
    )
  })

  it('chooses the closest swimming pool by air distance', () => {
    const location: Location = { label: 'Marienhof', lat: 50.90432, lon: 6.9532822, street: 'Marienhof', number: '1', addition: '' }
    expect(closestPool(location).name).toBe('Zollstockbad')
  })

  describe('API requests', () => {
    afterEach(() => vi.unstubAllGlobals())

    it('sends location data in a POST body and returns the response', async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ value: 123 }) })
      vi.stubGlobal('fetch', fetchMock)
      await expect(api('water', { lat: 50.9, lon: 6.9 })).resolves.toEqual({ value: 123 })
      expect(fetchMock).toHaveBeenCalledWith('/api/index.php?service=water', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat: 50.9, lon: 6.9 }),
      })
    })

    it('reports an unavailable service instead of treating it as successful', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }))
      await expect(api('water')).rejects.toThrow('Die Datenquelle ist zurzeit nicht erreichbar.')
    })

    it('preserves structured upstream failure reasons for user-facing messages', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: false,
          json: async () => ({ error: { code: 'upstream_unavailable' } }),
        })
      )

      await expect(api('mobility')).rejects.toMatchObject({ code: 'upstream_unavailable' })
      expect(apiErrorMessage(new ApiError('upstream_unavailable'), 'Bolt', 'fallback')).toBe(
        'Bolt: Datenquelle momentan nicht erreichbar (möglicher Ausfall).'
      )
    })
  })
})

describe('waste collection dates', () => {
  it('matches only the specified addresses for the Marienhof calendar', () => {
    const location: Location = { label: '', lat: 50.90432, lon: 6.9532822, street: '', number: '', addition: '' }
    for (const [street, number, addition, expected] of [
      ['Raderthalgürtel', '3', '', false],
      [' RADERTHALGÜRTEL ', '4', '', true],
      ['Raderthalgürtel', '4', 'a', true],
      ['Raderthalgürtel', '5', '', true],
      ['Raderthalgürtel', '6', 'D', true],
      ['Raderthalgürtel', '6', 'e', false],
      ['Raderthalgürtel', '7', '', false],
      ['Leichweg', '1', '', true],
      ['Leichweg', '3', '', true],
      ['Leichweg', '5', '', true],
      ['Leichweg', '1', 'a', false],
      ['Leichweg', '2', '', false],
      ['Marienhof', '1', '', false],
    ] as const) {
      expect(usesMarienhofWasteCalendar({ ...location, street, number, addition })).toBe(expected)
    }
  })

  it('chooses the next date per type across years, including today in Cologne', () => {
    const events = [
      { type: 'blue', day: 2, month: 1, year: 2027 },
      { type: 'grey', day: 31, month: 12, year: 2026 },
      { type: 'blue', day: 31, month: 12, year: 2026 },
      { type: 'grey', day: 30, month: 12, year: 2026 },
      { type: 'unknown', day: 1, month: 1, year: 2027 },
    ]
    const result = nextWasteEvents(events, new Date('2026-12-30T23:30:00Z'))
    expect(result.map(item => [item.label, item.date.getDate(), item.date.getMonth()]).sort()).toEqual([
      ['Papier', 31, 11],
      ['Restmüll', 31, 11],
    ])
  })

  it('does not invent dates for an empty or invalid calendar', () => {
    expect(nextWasteEvents([], new Date('2026-12-09T12:00:00Z'))).toEqual([])
    expect(nextWasteEvents([{ type: 'grey', day: 31, month: 2, year: 2027 }], new Date('2026-12-09T12:00:00Z'))).toEqual([])
  })
})

describe('Cologne event dates', () => {
  it('finds the next first-Thursday KölnTag and skips a public holiday', () => {
    expect(nextCologneTag(new Date('2026-12-14T12:00:00Z')).toISOString().slice(0, 10)).toBe('2027-01-07')
    expect(nextCologneTag(new Date('2026-01-01T10:00:00Z')).toISOString().slice(0, 10)).toBe('2026-02-05')
    expect(daysUntilCologneDate(new Date('2027-01-07T00:00:00Z'), new Date('2026-12-14T12:00:00Z'))).toBe(24)
  })

  it('shows the carnival countdown, carnival days, and the 11 November countdown in sequence', () => {
    expect(carnivalInfo(new Date('2027-02-03T12:00:00Z'))).toMatchObject({
      phase: 'before',
      daysRemaining: 1,
      date: new Date('2027-02-04T00:00:00Z'),
    })
    expect(carnivalInfo(new Date('2027-02-04T12:00:00Z'))).toMatchObject({
      phase: 'during',
      daysUntilAshWednesday: 6,
      date: new Date('2027-02-10T00:00:00Z'),
    })
    expect(carnivalInfo(new Date('2027-02-10T12:00:00Z'))).toMatchObject({
      phase: 'after',
      daysRemaining: 274,
      date: new Date('2027-11-11T00:00:00Z'),
    })
  })

  describe('Veedel event matching', () => {
    const address: Location = {
      label: 'Raderthalgürtel 4',
      lat: 50.9,
      lon: 6.95,
      street: 'Raderthalgürtel',
      district: 'Raderthal',
      number: '4',
      addition: '',
    }

    it('includes both Zollstock and Raderthal for Raderthalgürtel 4 through 6d', () => {
      for (const [number, addition] of [['4', ''], ['4', 'a'], ['5', ''], ['6', ''], ['6', 'd']]) {
        expect(neighborhoodsForLocation({ ...address, number, addition })).toEqual(['Zollstock', 'Raderthal'])
      }
      expect(neighborhoodsForLocation({ ...address, number: '6', addition: 'e' })).toEqual(['Raderthal'])
      expect(neighborhoodsForLocation({ ...address, number: '6', addition: 'd2' })).toEqual(['Raderthal'])
      expect(neighborhoodsForLocation({ ...address, number: '7' })).toEqual(['Raderthal'])
    })

    it('uses the geocoded neighborhood for other addresses', () => {
      expect(neighborhoodsForLocation({
        district: 'Zollstock',
        street: 'Vorgebirgstraße',
        number: '12',
        addition: '',
        lat: 50.9098693,
        lon: 6.941747,
      })).toEqual(['Zollstock'])
    })

    it('includes an adjacent Veedel within 250 metres of its boundary', () => {
      expect(neighborhoodsNearLocation(50.90432, 6.9532822)).toContain('Raderthal')
      expect(neighborhoodsNearLocation(50.9098693, 6.941747)).toEqual(['Zollstock'])
    })

    it('matches events by the assigned Veedel or the exact route street', () => {
      const events = [
        {
          id: 'zollstockzug',
          title: 'Zollstocker Veedelszoch',
          type: 'carnival-procession' as const,
          date: '2027-02-07',
          neighborhoods: ['Zollstock'],
          sourceName: 'Veedelsverein',
          sourceUrl: 'https://example.org',
          verifiedAt: '2026-12-17',
        },
        {
          id: 'street-event',
          title: 'Zug auf dem Raderthalgürtel',
          type: 'carnival-procession' as const,
          date: '2027-02-07',
          neighborhoods: ['Rodenkirchen'],
          routeStreets: ['RADERTHALGÜRTEL'],
          sourceName: 'Veedelsverein',
          sourceUrl: 'https://example.org',
          verifiedAt: '2026-12-17',
        },
      ]
      expect(veedelEventsForLocation(events, address).map((event) => event.id)).toEqual([
        'zollstockzug',
        'street-event',
      ])
      const borderingAddress: Location = {
        label: 'Marienhof 1',
        lat: 50.90432,
        lon: 6.9532822,
        street: 'Marienhof',
        district: 'Zollstock',
        number: '1',
        addition: '',
      }
      expect(
        veedelEventsForLocation(
          [{ ...events[1]!, neighborhoods: ['Raderthal'], routeStreets: [] }],
          borderingAddress
        ).map((event) => event.id)
      ).toEqual(['street-event'])
      expect(veedelEventsForLocation(events, null)).toEqual([])
    })

    it('prioritizes the home Veedel, then sorts each group by date and distance', () => {
      const event = (
        id: string,
        date: string,
        neighborhoods: string[],
        type: 'street-festival' | 'neighborhood-event' | 'carnival-procession' | 'christmas-market' = 'neighborhood-event',
        endDate?: string,
        venueCoordinates?: { lat: number; lon: number },
      ) => ({
        id,
        title: id,
        type,
        date,
        ...(endDate ? { endDate } : {}),
        ...(venueCoordinates ? { venueCoordinates } : {}),
        neighborhoods,
        sourceName: 'Veranstalter',
        sourceUrl: 'https://example.org',
        verifiedAt: '2026-12-17',
      })
      const events = [
        event('near-later', '2027-09-12', ['Zollstock'], 'christmas-market', undefined, {
          lat: 50.90432,
          lon: 6.9532822,
        }),
        event('outside', '2027-03-01', ['Ehrenfeld']),
        event('expired', '2026-12-16', ['Zollstock']),
        event('far', '2027-02-01', ['Zollstock'], 'christmas-market', undefined, {
          lat: 50.9098693,
          lon: 6.941747,
        }),
        event('carnival', '2027-02-09', ['Zollstock'], 'carnival-procession'),
        event('near-early', '2027-08-01', ['Zollstock'], 'christmas-market', undefined, {
          lat: 50.90432,
          lon: 6.9532822,
        }),
        event('unlocated', '2027-01-08', ['Zollstock']),
        event('same-day-unlocated', '2027-02-01', ['Zollstock']),
        event('same-day-near', '2027-02-01', ['Zollstock'], 'neighborhood-event', undefined, {
          lat: 50.90432,
          lon: 6.9532822,
        }),
        event('other-early', '2027-01-01', ['Raderthal'], 'neighborhood-event', undefined, {
          lat: 50.90432,
          lon: 6.9532822,
        }),
        event('other-later', '2027-02-01', ['Raderthal'], 'neighborhood-event', undefined, {
          lat: 50.90433,
          lon: 6.9532822,
        }),
        event('other-near', '2027-02-01', ['Raderthal'], 'neighborhood-event', undefined, {
          lat: 50.90432,
          lon: 6.9532822,
        }),
      ]

      const upcoming = upcomingVeedelEventsForLocation(events, {
          ...address,
          lat: 50.90432,
          lon: 6.9532822,
          number: '6',
          addition: 'd',
        }, new Date('2027-01-01T12:00:00+01:00'))

      expect(upcoming.map(({ id }) => id)).toEqual([
        'unlocated', 'same-day-near', 'far', 'same-day-unlocated', 'near-early', 'near-later',
        'other-early', 'other-near', 'other-later',
      ])
      expect(upcoming[1]?.distanceMeters).toBe(0)
      expect(upcoming[2]?.distanceMeters).toBeGreaterThan(1000)
      expect(upcoming.find(({ id }) => id === 'unlocated')?.isInOwnVeedel).toBe(true)
      expect(upcoming.find(({ id }) => id === 'other-early')?.isInOwnVeedel).toBe(false)
      expect(upcomingVeedelEventsForLocation(events, null, new Date('2027-01-01T12:00:00+01:00'))).toEqual([])
    })

    it('uses the containing Veedel when the address has no geocoded district', () => {
      const event = {
        title: 'Event',
        type: 'neighborhood-event' as const,
        sourceName: 'Veranstalter',
        sourceUrl: 'https://example.org',
        verifiedAt: '2026-12-17',
      }
      const events = [
        { ...event, id: 'adjacent', date: '2027-01-01', neighborhoods: ['Neustadt/Süd'],
          venueCoordinates: { lat: 50.9226442, lon: 6.9593052 } },
        { ...event, id: 'home', date: '2027-06-01', neighborhoods: ['Altstadt-Süd'] },
      ]
      const location: Location = {
        label: 'Severinstraße 14',
        lat: 50.9226442,
        lon: 6.9593052,
        street: 'Severinstraße',
        number: '14',
        addition: '',
      }
      expect(upcomingVeedelEventsForLocation(events, location, new Date('2027-01-01T12:00:00+01:00'))
        .map(({ id }) => id)).toEqual(['home', 'adjacent'])
    })

    it('only includes other Veedel events with a venue within 1.5 km air distance', () => {
      const location = { ...address, lat: 50.90432, lon: 6.9532822 }
      const event = {
        title: 'Event',
        type: 'neighborhood-event' as const,
        date: '2027-01-01',
        sourceName: 'Veranstalter',
        sourceUrl: 'https://example.org',
        verifiedAt: '2026-12-17',
      }
      const latitudeOffset = (meters: number) => meters / 6371000 * 180 / Math.PI
      const events = [
        { ...event, id: 'other-inside', neighborhoods: ['Raderthal'],
          venueCoordinates: { lat: location.lat + latitudeOffset(1499.99), lon: location.lon } },
        { ...event, id: 'other-limit', neighborhoods: ['Raderthal'],
          venueCoordinates: { lat: location.lat + latitudeOffset(1500), lon: location.lon } },
        { ...event, id: 'other-outside', neighborhoods: ['Raderthal'],
          venueCoordinates: { lat: location.lat + latitudeOffset(1500.01), lon: location.lon } },
        { ...event, id: 'other-unknown', neighborhoods: ['Raderthal'] },
        { ...event, id: 'home-far', neighborhoods: ['Zollstock'],
          venueCoordinates: { lat: location.lat + latitudeOffset(3000), lon: location.lon } },
        { ...event, id: 'home-unknown', neighborhoods: ['Zollstock'] },
        { ...event, id: 'both-unknown', neighborhoods: ['Zollstock', 'Raderthal'] },
      ]

      const upcoming = upcomingVeedelEventsForLocation(events, location, new Date('2027-01-01T12:00:00+01:00'))
      expect(upcoming.map(({ id }) => id)).toEqual([
        'home-far', 'home-unknown', 'both-unknown', 'other-inside', 'other-limit',
      ])
      expect(upcoming.find(({ id }) => id === 'other-inside')?.distanceMeters).toBeCloseTo(1499.99, 2)
      expect(upcoming.find(({ id }) => id === 'other-limit')?.distanceMeters).toBeCloseTo(1500, 5)
    })

    it('matches the 2027 Geisterzug in Zollstock and both Südstadt neighborhoods', () => {
      const event = veedelEvents.find(({ id }) => id === 'geisterzug-2027')!
      expect(event).toMatchObject({ date: '2027-01-30', time: '19:00 Uhr' })
      for (const [lat, lon] of [[50.9098693, 6.941747], [50.922456, 6.9435157], [50.9226442, 6.9593052]] as const) {
        expect(veedelEventsForLocation([event], { ...address, lat, lon })).toEqual([event])
      }
    })

    it('limits event results to five pages of three items', () => {
      const events = Array.from({ length: 20 }, (_, index) => ({
        id: `event-${index}`,
        title: `Event ${index}`,
        type: 'neighborhood-event' as const,
        date: `2027-07-${String(index + 1).padStart(2, '0')}`,
        neighborhoods: ['Zollstock'],
        sourceName: 'Veranstalter',
        sourceUrl: 'https://example.org',
        verifiedAt: '2026-12-17',
      }))

      expect(
        upcomingVeedelEventsForLocation(events, address, new Date('2027-01-01T12:00:00+01:00'))
      ).toHaveLength(15)
    })

    it('includes active multi-day markets, including one ending today, and excludes expired ones', () => {
      const events = [
        {
          id: 'active-market',
          title: 'VeedelsAdvent',
          type: 'christmas-market' as const,
          date: '2026-11-18',
          endDate: '2026-12-23',
          neighborhoods: ['Zollstock'],
          sourceName: 'koeln.de',
          sourceUrl: 'https://example.org',
          verifiedAt: '2026-12-17',
        },
        {
          id: 'ending-today',
          title: 'Wintermarkt',
          type: 'christmas-market' as const,
          date: '2026-12-10',
          endDate: '2026-12-17',
          neighborhoods: ['Zollstock'],
          sourceName: 'koeln.de',
          sourceUrl: 'https://example.org',
          verifiedAt: '2026-12-17',
        },
        {
          id: 'expired-market',
          title: 'Alter Markt',
          type: 'christmas-market' as const,
          date: '2026-12-01',
          endDate: '2026-12-16',
          neighborhoods: ['Zollstock'],
          sourceName: 'koeln.de',
          sourceUrl: 'https://example.org',
          verifiedAt: '2026-12-17',
        },
      ]

      expect(
        upcomingVeedelEventsForLocation(events, address, new Date('2026-12-17T12:00:00+01:00')).map(({ id }) => id)
      ).toEqual(['active-market', 'ending-today'])
    })

    it('prioritizes the selected Veedel over nearby venues', () => {
      const location: Location = {
        label: 'Severinstraße 14',
        lat: 50.9226442,
        lon: 6.9593052,
        street: 'Severinstraße',
        district: 'Altstadt-Süd',
        number: '14',
        addition: '',
      }
      expect(neighborhoodsForLocation(location)).toEqual(['Altstadt-Süd', 'Neustadt/Süd'])

      const upcoming = upcomingVeedelEventsForLocation(
        veedelEvents,
        location,
        new Date('2026-12-17T12:00:00+01:00')
      )
      expect(upcoming.map(({ id }) => id)).toEqual(expect.arrayContaining([
        'weihnachtsmarkt-chlodwigplatz-2026',
        'hafen-weihnachtsmarkt-2026',
        'kleinster-weihnachtsmarkt-volksgarten-2026',
        'suedstadtfest-2027',
        'dae-laengste-desch-2027',
      ]))
      const firstOtherVeedel = upcoming.findIndex(({ neighborhoods }) => !neighborhoods.includes('Altstadt-Süd'))
      expect(firstOtherVeedel).toBeGreaterThan(0)
      expect(upcoming.slice(firstOtherVeedel).every(({ neighborhoods }) => !neighborhoods.includes('Altstadt-Süd'))).toBe(true)
      expect(upcoming.findIndex(({ id }) => id === 'weihnachtsmarkt-chlodwigplatz-2026')).toBeLessThan(
        upcoming.findIndex(({ id }) => id === 'dae-laengste-desch-2027')
      )
      expect(upcoming.find(({ id }) => id === 'dae-laengste-desch-2027')?.distanceMeters).toBeGreaterThan(0)
    })
  })

  it('uses the Cologne calendar day around midnight and resumes the next season after 11 November', () => {
    expect(nextCologneTag(new Date('2026-12-10T23:30:00Z')).toISOString().slice(0, 10)).toBe('2027-01-07')
    expect(carnivalInfo(new Date('2026-11-12T12:00:00Z'))).toMatchObject({
      phase: 'before',
      date: new Date('2027-02-04T00:00:00Z'),
    })
  })
})
