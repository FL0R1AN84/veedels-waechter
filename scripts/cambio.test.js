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
        echo json_encode(cambioStations($input['information'], $input['status'], 0, 0, 500, $input['now']), JSON_THROW_ON_ERROR);
    } catch (RuntimeException $error) {
        fwrite(STDERR, $error->getMessage());
        exit(1);
    }
  `
  return spawnSync('php', ['-r', php], { input: JSON.stringify(input), encoding: 'utf8' })
}

describe('cambio station data', () => {
  it('joins stations by id and includes only nearby rentable cars', () => {
    const result = run(data(
      [station('available', 0.1), station('empty', 0.2), station('closed', 0.3), station('outside', 0.501)],
      [status('outside', 3), status('closed', 5, { is_renting: false }), status('empty', 0), status('available', 2)],
    ))
    expect(result.status).toBe(0)
    expect(JSON.parse(result.stdout).stations).toEqual([
      { provider: 'cambio', name: 'available', lat: 0.1, lon: 0, distance: 100, count: 2 },
    ])
  })

  it('rejects stale feed or station status and missing nearby status', () => {
    for (const input of [
      data([station('a', 0.1)], [status('a', 2)], timestamp(-3601)),
      data([station('a', 0.1)], [status('a', 2, { last_reported: timestamp(-3601) })]),
      data([station('a', 0.1)], []),
      data([station('a', 0.1)], [status('a', 2, { is_renting: null })]),
    ]) {
      const result = run(input)
      expect(result.status).toBe(1)
      expect(result.stderr).toMatch(/Invalid or stale cambio/)
    }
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
})
