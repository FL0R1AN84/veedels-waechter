import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, carnivalInfo, closestPool, daysUntilCologneDate, dwdWarningsUrl, inCologne, locationFromFeature, nextCologneTag, nextWasteEvents, usesMarienhofWasteCalendar } from './utils'
import type { Location } from './types'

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

  it('uses the Cologne calendar day around midnight and resumes the next season after 11 November', () => {
    expect(nextCologneTag(new Date('2026-12-10T23:30:00Z')).toISOString().slice(0, 10)).toBe('2027-01-07')
    expect(carnivalInfo(new Date('2026-11-12T12:00:00Z'))).toMatchObject({
      phase: 'before',
      date: new Date('2027-02-04T00:00:00Z'),
    })
  })
})
