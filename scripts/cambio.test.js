import { spawnSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'

const now = Math.floor(Date.now() / 1000)
const timestamp = offset => new Date((now + offset) * 1000).toISOString()
const station = (id, lat) => ({ station_id: id, name: [{ text: id, language: 'de' }], lat, lon: 0 })
const status = (id, count, overrides = {}) => ({
  station_id: id, num_vehicles_available: count, is_installed: true, is_renting: true,
  last_reported: timestamp(0), ...overrides,
})
const data = (stations, statuses, updated = timestamp(0)) => ({
  information: { data: { stations } },
  status: { last_updated: updated, data: { stations: statuses } },
  now,
})

function run(input) {
  const php = `
    require getcwd() . '/api/cambio.php';
    function distance(float $a, float $b, float $c, float $d): float { return abs($a - $c) * 1000; }
    $input = json_decode(stream_get_contents(STDIN), true, 512, JSON_THROW_ON_ERROR);
    try {
        echo json_encode(sharingStations($input['provider'] ?? 'cambio', $input['information'], $input['status'], 0, 0, 500, $input['now']), JSON_THROW_ON_ERROR);
    } catch (RuntimeException $error) {
        fwrite(STDERR, $error->getMessage());
        exit(1);
    }
  `
  return spawnSync('php', ['-r', php], { input: JSON.stringify(input), encoding: 'utf8' })
}

describe('cambio station data', () => {
  it('joins stations by id and includes nearby rentable stations even when empty', () => {
    const result = run(data(
      [station('available', 0.1), station('empty', 0.2), station('closed', 0.3), station('outside', 0.501)],
      [status('outside', 3), status('closed', 5, { is_renting: false }), status('empty', 0), status('available', 2)],
    ))
    expect(result.status).toBe(0)
    expect(JSON.parse(result.stdout).stations).toEqual([
      { provider: 'cambio', name: 'available', lat: 0.1, lon: 0, distance: 100, count: 2 },
      { provider: 'cambio', name: 'empty', lat: 0.2, lon: 0, distance: 200, count: 0 },
    ])
  })

  it('shows stations without counts when the feed is stale or unavailable', () => {
    const stale = data([station('a', 0.1), station('outside', 0.6)], [status('a', 0)], timestamp(-3601))
    for (const input of [stale, { ...stale, status: null }]) {
      const result = run(input)
      expect(result.status).toBe(0)
      expect(JSON.parse(result.stdout)).toMatchObject({
        stations: [{ name: 'a', count: null }], updated: null, statusAvailable: false,
        statusUpdated: input.status ? new Date((now - 3601) * 1000).toISOString().replace('.000Z', '+00:00') : null,
      })
    }
  })

  it('marks individual missing, invalid or stale statuses unknown without hiding other stations', () => {
    for (const [badStatus, reason] of [
      [null, 'partial_status'],
      [status('b', 2, { last_reported: timestamp(-3601) }), 'stale_data'],
      [status('b', 2, { is_renting: null }), 'invalid_response'],
    ]) {
      const result = run(data(
        [station('a', 0.1), station('b', 0.2)],
        [status('a', 2), ...(badStatus ? [badStatus] : [])],
      ))
      expect(result.status).toBe(0)
      expect(result.stderr).toContain(`state=partial reason=${reason}`)
      expect(JSON.parse(result.stdout)).toMatchObject({
        statusAvailable: false, statusReason: reason,
        stations: [{ name: 'a', count: 2 }, { name: 'b', count: null }],
      })
    }
  })

  it('reports the oldest nearby station status even when the feed itself is fresh', () => {
    const result = run(data(
      [station('a', 0.1), station('outside', 0.6)],
      [status('a', 2, { last_reported: timestamp(-7200) }), status('outside', 1, { last_reported: timestamp(-10800) })],
    ))
    expect(result.status).toBe(0)
    expect(JSON.parse(result.stdout)).toMatchObject({
      stations: [{ name: 'a', count: null }], statusAvailable: false,
      statusUpdated: new Date((now - 7200) * 1000).toISOString().replace('.000Z', '+00:00'),
    })
  })

  it('rejects invalid station information instead of treating it as an empty result', () => {
    const result = run({ ...data([], []), information: { data: {} } })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('cambio station information feed is missing stations')
  })

  it('accepts status at the one-hour boundary', () => {
    const result = run(data(
      [station('a', 0.1)],
      [status('a', 1, { last_reported: timestamp(-3600) })],
      timestamp(-3600),
    ))
    expect(result.status).toBe(0)
    expect(JSON.parse(result.stdout).stations[0].count).toBe(1)
  })

  it('returns Flinkster stations without availability and filters the radius', () => {
    const result = run({
      ...data([station('nearby', 0.1), station('outside', 0.6)], []),
      provider: 'Flinkster', status: null,
    })
    expect(result.status).toBe(0)
    expect(JSON.parse(result.stdout)).toMatchObject({
      stations: [{ provider: 'Flinkster', name: 'nearby', distance: 100, count: null }],
      statusAvailable: false, updated: null,
    })
  })

  it('passes through secure station web links and rejects unsafe links', () => {
    const result = run({
      ...data([
        { ...station('cambio', 0.1), rental_uris: { web: 'https://www.cambio-carsharing.de/stationen/station/lux-12-28' } },
        { ...station('unsafe', 0.2), rental_uris: { web: 'javascript:alert(1)' } },
        { ...station('credentials', 0.3), rental_uris: { web: 'https://user@example.com/station' } },
        station('missing', 0.4),
      ], []),
      status: null,
    })
    expect(result.status).toBe(0)
    const stations = JSON.parse(result.stdout).stations
    expect(stations[0].url).toBe('https://www.cambio-carsharing.de/stationen/station/lux-12-28')
    expect(stations.slice(1).every(item => !('url' in item))).toBe(true)
    expect(result.stderr).toContain('reason=invalid_station_web_url')
  })
})
