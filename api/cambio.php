<?php
declare(strict_types=1);

function sharingStations(string $provider, array $information, ?array $status, float $lat, float $lon, float $radius, int $now): array
{
    $stations = $information['data']['stations'] ?? null;
    if (!is_array($stations)) {
        throw new RuntimeException("Invalid $provider station information feed");
    }

    $statuses = $status['data']['stations'] ?? null;
    $timestamp = $status['last_updated'] ?? null;
    $updated = is_string($timestamp) ? strtotime($timestamp) : false;
    $statusAvailable = is_array($statuses) && $updated !== false && $now - $updated <= 3600 && $updated <= $now + 300;
    if ($status !== null && !$statusAvailable) {
        error_log("GBFS $provider: Invalid or stale station status feed; showing stations without availability");
    }
    $byId = [];
    if (is_array($statuses)) {
        foreach ($statuses as $item) {
            if (!is_array($item) || !is_string($item['station_id'] ?? null) || isset($byId[$item['station_id']])) {
                error_log("GBFS $provider: Invalid station status feed; showing stations without availability");
                $statusAvailable = false;
                $byId = [];
                break;
            }
            $byId[$item['station_id']] = $item;
        }
    }

    $result = [];
    $incompleteStatus = false;
    $oldestUpdate = $statusAvailable ? $updated : null;
    $statusUpdated = $updated === false ? null : $updated;
    foreach ($stations as $station) {
        if (!is_array($station) || !is_string($station['station_id'] ?? null) ||
            !is_numeric($station['lat'] ?? null) || !is_numeric($station['lon'] ?? null)) {
            throw new RuntimeException("Invalid $provider station information");
        }
        $meters = distance($lat, $lon, (float) $station['lat'], (float) $station['lon']);
        if ($meters > $radius) {
            continue;
        }
        $count = null;
        $item = $byId[$station['station_id']] ?? null;
        $reportedValue = is_array($item) ? ($item['last_reported'] ?? null) : null;
        $reported = is_string($reportedValue) ? strtotime($reportedValue) : false;
        if ($reported !== false) {
            $statusUpdated = $statusUpdated === null ? $reported : min($statusUpdated, $reported);
        }
        if ($statusAvailable) {
            if (!is_array($item) || !is_int($item['num_vehicles_available'] ?? null) || $item['num_vehicles_available'] < 0 ||
                !is_bool($item['is_installed'] ?? null) || !is_bool($item['is_renting'] ?? null) ||
                $reported === false || $now - $reported > 3600 || $reported > $now + 300) {
                $incompleteStatus = true;
            } else {
                $oldestUpdate = min($oldestUpdate, $reported);
                if (!$item['is_installed'] || !$item['is_renting']) {
                    continue;
                }
                $count = $item['num_vehicles_available'];
            }
        }
        $names = $station['name'] ?? null;
        if (!is_array($names) || !is_string($names[0]['text'] ?? null) || trim($names[0]['text']) === '') {
            throw new RuntimeException("Invalid $provider station name");
        }
        $entry = [
            'provider' => $provider, 'name' => $names[0]['text'], 'lat' => (float) $station['lat'],
            'lon' => (float) $station['lon'], 'distance' => (int) round($meters),
            'count' => $count,
        ];
        $web = $station['rental_uris']['web'] ?? null;
        if ($web !== null) {
            $parts = is_string($web) ? parse_url($web) : false;
            if (is_string($web) && filter_var($web, FILTER_VALIDATE_URL) !== false && !str_contains($web, '\\') &&
                $parts !== false && strtolower($parts['scheme'] ?? '') === 'https' && !empty($parts['host']) &&
                !isset($parts['user']) && !isset($parts['pass'])) {
                $entry['url'] = $web;
            } else {
                error_log("GBFS $provider: Invalid station web URL");
            }
        }
        $result[] = $entry;
    }
    if ($incompleteStatus) {
        error_log("GBFS $provider: Missing, invalid or stale station status; availability is incomplete");
    }
    return [
        'stations' => $result,
        'updated' => $oldestUpdate === null ? null : gmdate(DATE_ATOM, $oldestUpdate),
        'statusAvailable' => $statusAvailable && !$incompleteStatus,
        'statusUpdated' => $statusUpdated === null ? null : gmdate(DATE_ATOM, $statusUpdated),
    ];
}
