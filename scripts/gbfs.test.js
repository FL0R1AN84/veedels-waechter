import { spawnSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'

const now = Math.floor(Date.now() / 1000)

function run(input) {
  const php = `
    require getcwd() . '/api/gbfs.php';
    $input = json_decode(stream_get_contents(STDIN), true, 512, JSON_THROW_ON_ERROR);
    try {
        echo json_encode(vehicleFeedData($input['feed'], 'vehicles', $input['now']), JSON_THROW_ON_ERROR);
    } catch (DataSourceException $error) {
        fwrite(STDERR, json_encode(['reason' => $error->reason, 'message' => $error->getMessage()], JSON_THROW_ON_ERROR));
        exit(1);
    }
  `
  return spawnSync('php', ['-r', php], { input: JSON.stringify(input), encoding: 'utf8' })
}

describe('GBFS vehicle feed data', () => {
  it('keeps stale vehicle records and identifies their timestamp', () => {
    const feed = { last_updated: now - 3601, data: { vehicles: [{ vehicle_id: 'old', lat: 50.94 }] } }
    const result = run({ feed, now })

    expect(result.status).toBe(0)
    expect(JSON.parse(result.stdout)).toEqual({
      items: feed.data.vehicles,
      updated: now - 3601,
      ageSeconds: 3601,
      stale: true,
    })
  })

  it('accepts a feed exactly one hour old as current', () => {
    const result = run({
      feed: { last_updated: now - 3600, data: { vehicles: [] } },
      now,
    })

    expect(result.status).toBe(0)
    expect(JSON.parse(result.stdout).stale).toBe(false)
  })

  it('distinguishes invalid timestamps from timestamps in the future', () => {
    for (const [lastUpdated, reason] of [['invalid', 'invalid_timestamp'], [now + 301, 'future_timestamp']]) {
      const result = run({
        feed: { last_updated: lastUpdated, data: { vehicles: [] } },
        now,
      })

      expect(result.status).toBe(1)
      expect(JSON.parse(result.stderr).reason).toBe(reason)
    }
  })

  it('rejects a response without a vehicle list as invalid data, not stale data', () => {
    const result = run({ feed: { last_updated: now }, now })

    expect(result.status).toBe(1)
    expect(JSON.parse(result.stderr).reason).toBe('invalid_response')
  })
})
