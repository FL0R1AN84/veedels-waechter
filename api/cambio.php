<?php
declare(strict_types=1);

require_once __DIR__ . '/gbfs.php';

function sharingStations(
    string $provider,
    array $information,
    ?array $status,
    float $lat,
    float $lon,
    float $radius,
    int $now,
    ?string $statusFailureReason = null
): array
{
    $stations = $information['data']['stations'] ?? null;
    if (!is_array($stations)) {
        throw new DataSourceException('invalid_response', "$provider station information feed is missing stations");
    }

    $statuses = $status['data']['stations'] ?? null;
    $timestamp = $status['last_updated'] ?? null;
    $updated = is_numeric($timestamp)
        ? (int) $timestamp
        : (is_string($timestamp) ? strtotime($timestamp) : false);
    $statusReason = $statusFailureReason;
    if ($statusReason === null && $status === null) {
        $statusReason = 'not_provided';
    } elseif ($statusReason === null && !is_array($statuses)) {
        $statusReason = 'invalid_response';
    } elseif ($statusReason === null && !$updated) {
        $statusReason = 'invalid_timestamp';
    } elseif ($statusReason === null && $updated > $now + 300) {
        $statusReason = 'future_timestamp';
    } elseif ($statusReason === null && $now - $updated > 3600) {
        $statusReason = 'stale_data';
    }
    $statusAvailable = $statusReason === null;
    $byId = [];
    if (is_array($statuses)) {
        foreach ($statuses as $item) {
            if (!is_array($item) || !is_string($item['station_id'] ?? null) || isset($byId[$item['station_id']])) {
                $statusReason = 'invalid_response';
                $statusAvailable = false;
                $byId = [];
                break;
            }
            $byId[$item['station_id']] = $item;
        }
    }

    $result = [];
    $incompleteStatus = false;
    $incompleteReasons = [];
    $oldestUpdate = $statusAvailable ? $updated : null;
    $statusUpdated = $updated === false ? null : $updated;
    foreach ($stations as $station) {
        if (!is_array($station) || !is_string($station['station_id'] ?? null) ||
            !is_numeric($station['lat'] ?? null) || !is_numeric($station['lon'] ?? null)) {
            throw new DataSourceException('invalid_response', "$provider station information entry is invalid");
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
            if (!is_array($item)) {
                $incompleteStatus = true;
                $incompleteReasons[] = 'partial_status';
            } elseif (!is_int($item['num_vehicles_available'] ?? null) || $item['num_vehicles_available'] < 0 ||
                !is_bool($item['is_installed'] ?? null) || !is_bool($item['is_renting'] ?? null)) {
                $incompleteStatus = true;
                $incompleteReasons[] = 'invalid_response';
            } elseif ($reported === false) {
                $incompleteStatus = true;
                $incompleteReasons[] = 'invalid_timestamp';
            } elseif ($reported > $now + 300) {
                $incompleteStatus = true;
                $incompleteReasons[] = 'future_timestamp';
            } elseif ($now - $reported > 3600) {
                $incompleteStatus = true;
                $incompleteReasons[] = 'stale_data';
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
            throw new DataSourceException('invalid_response', "$provider station name is missing or invalid");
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
                error_log("GBFS provider=$provider state=warning reason=invalid_station_web_url");
            }
        }
        $result[] = $entry;
    }
    if ($incompleteStatus) {
        $uniqueReasons = array_unique($incompleteReasons);
        $statusReason = count($uniqueReasons) === 1 ? array_values($uniqueReasons)[0] : 'partial_status';
        $statusAvailable = false;
    }
    if (!$statusAvailable) {
        $updatedAt = $statusUpdated === null ? '' : ' last_updated=' . gmdate(DATE_ATOM, $statusUpdated);
        $age = $statusUpdated === null ? '' : ' age_seconds=' . max(0, $now - $statusUpdated);
        error_log("GBFS provider=$provider state=partial reason=$statusReason$updatedAt$age");
    }
    return [
        'stations' => $result,
        'updated' => $oldestUpdate === null ? null : gmdate(DATE_ATOM, $oldestUpdate),
        'statusAvailable' => $statusAvailable && !$incompleteStatus,
        'statusUpdated' => $statusUpdated === null ? null : gmdate(DATE_ATOM, $statusUpdated),
        'statusReason' => $statusAvailable && !$incompleteStatus ? null : $statusReason,
    ];
}
