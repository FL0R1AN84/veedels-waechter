import { describe, expect, it } from 'vitest'
import { closestPool, inCologne, locationFromFeature, nextWasteEvents } from './utils'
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

  it('chooses the closest swimming pool by air distance', () => {
    const location: Location = { label: 'Marienhof', lat: 50.90432, lon: 6.9532822, street: 'Marienhof', number: '1', addition: '' }
    expect(closestPool(location).name).toBe('Zollstockbad')
  })
})

describe('waste collection dates', () => {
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
