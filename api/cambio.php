<?php
declare(strict_types=1);

function cambioStations(array $information, array $status, float $lat, float $lon, float $radius, int $now): array
{
    $stations = $information['data']['stations'] ?? null;
    $statuses = $status['data']['stations'] ?? null;
    $updated = isset($status['last_updated']) ? strtotime((string) $status['last_updated']) : false;
    if (!is_array($stations) || !is_array($statuses) || !$updated || $now - $updated > 3600 || $updated > $now + 300) {
        throw new RuntimeException('Invalid or stale cambio station feed');
    }

    $byId = [];
    foreach ($statuses as $item) {
        if (!is_array($item) || !is_string($item['station_id'] ?? null) || isset($byId[$item['station_id']])) {
            throw new RuntimeException('Invalid cambio station status');
        }
        $byId[$item['station_id']] = $item;
    }

    $result = [];
    foreach ($stations as $station) {
        if (!is_array($station) || !is_string($station['station_id'] ?? null) ||
            !is_numeric($station['lat'] ?? null) || !is_numeric($station['lon'] ?? null)) {
            throw new RuntimeException('Invalid cambio station information');
        }
        $meters = distance($lat, $lon, (float) $station['lat'], (float) $station['lon']);
        if ($meters > $radius) {
            continue;
        }
        $item = $byId[$station['station_id']] ?? null;
        $reported = is_array($item) && isset($item['last_reported']) ? strtotime((string) $item['last_reported']) : false;
        if (!is_array($item) || !is_int($item['num_vehicles_available'] ?? null) || $item['num_vehicles_available'] < 0 ||
            !is_bool($item['is_installed'] ?? null) || !is_bool($item['is_renting'] ?? null) ||
            !$reported || $now - $reported > 3600 || $reported > $now + 300) {
            throw new RuntimeException('Invalid or stale cambio station status');
        }
        $updated = min($updated, $reported);
        if (!$item['is_installed'] || !$item['is_renting'] || $item['num_vehicles_available'] === 0) {
            continue;
        }
        $names = $station['name'] ?? null;
        if (!is_array($names) || !is_string($names[0]['text'] ?? null) || trim($names[0]['text']) === '') {
            throw new RuntimeException('Invalid cambio station name');
        }
        $result[] = [
            'provider' => 'cambio', 'name' => $names[0]['text'], 'lat' => (float) $station['lat'],
            'lon' => (float) $station['lon'], 'distance' => (int) round($meters),
            'count' => $item['num_vehicles_available'],
        ];
    }
    return ['stations' => $result, 'updated' => gmdate(DATE_ATOM, $updated)];
}
