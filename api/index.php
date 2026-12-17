<?php
declare(strict_types=1);

require_once __DIR__ . '/cambio.php';

date_default_timezone_set('Europe/Berlin');
ini_set('display_errors', '0');
ini_set('log_errors', '1');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function respond(array $data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    exit;
}

function request(string $url, int $maxBytes = 12000000, array $headers = [], ?string $postBody = null): array
{
    $curl = curl_init($url);
    if ($curl === false) {
        throw new RuntimeException('Request initialization failed');
    }
    $body = '';
    curl_setopt_array($curl, [
        CURLOPT_RETURNTRANSFER => false,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 18,
        CURLOPT_FILETIME => true,
        CURLOPT_USERAGENT => 'VeedelsWaechter/0.1 (+https://veedels.waechter.koeln)',
        CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk) use (&$body, $maxBytes): int {
            if (strlen($body) + strlen($chunk) > $maxBytes) {
                return 0;
            }
            $body .= $chunk;
            return strlen($chunk);
        },
    ]);
    if ($headers) {
        curl_setopt($curl, CURLOPT_HTTPHEADER, $headers);
    }
    if ($postBody !== null) {
        curl_setopt($curl, CURLOPT_POST, true);
        curl_setopt($curl, CURLOPT_POSTFIELDS, $postBody);
    }
    $success = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    $modified = curl_getinfo($curl, CURLINFO_FILETIME);
    $error = curl_error($curl);
    if ($success === false || $status !== 200) {
        throw new RuntimeException("Upstream request failed ($status): $error");
    }
    return ['body' => $body, 'modified' => $modified];
}

function jsonRequest(string $url, array $headers = [], ?string $postBody = null): array
{
    try {
        $decoded = json_decode(request($url, 12000000, $headers, $postBody)['body'], true, 512, JSON_THROW_ON_ERROR);
    } catch (JsonException $error) {
        throw new RuntimeException('Invalid upstream JSON', 0, $error);
    }
    if (!is_array($decoded)) {
        throw new RuntimeException('Unexpected upstream response');
    }
    return $decoded;
}

function queryUrl(string $base, array $parameters): string
{
    return $base . '?' . http_build_query($parameters, '', '&', PHP_QUERY_RFC3986);
}

function requiredString(array $input, string $key, int $maxLength = 200): string
{
    $value = $input[$key] ?? null;
    if (!is_string($value) || trim($value) === '' || mb_strlen($value) > $maxLength) {
        throw new InvalidArgumentException("Invalid $key");
    }
    return trim($value);
}

function coordinate(array $input, string $key, float $min, float $max): float
{
    $value = $input[$key] ?? null;
    if (!is_numeric($value) || (float) $value < $min || (float) $value > $max) {
        throw new InvalidArgumentException("Invalid $key");
    }
    return (float) $value;
}

function distance(float $lat1, float $lon1, float $lat2, float $lon2): float
{
    $lat = deg2rad($lat2 - $lat1);
    $lon = deg2rad($lon2 - $lon1);
    $a = sin($lat / 2) ** 2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($lon / 2) ** 2;
    return 12742000 * asin(min(1, sqrt($a)));
}

function pointInPolygon(float $lat, float $lon, string $polygon): bool
{
    $points = [];
    foreach (preg_split('/\s+/', trim($polygon)) ?: [] as $coordinatePair) {
        $coordinates = explode(',', $coordinatePair, 2);
        if (count($coordinates) !== 2 || !is_numeric($coordinates[0]) || !is_numeric($coordinates[1])) {
            continue;
        }
        $points[] = [(float) $coordinates[0], (float) $coordinates[1]];
    }
    if (count($points) < 3) {
        return false;
    }

    $inside = false;
    for ($i = 0, $j = count($points) - 1; $i < count($points); $j = $i++) {
        [$latI, $lonI] = $points[$i];
        [$latJ, $lonJ] = $points[$j];
        if (($latI > $lat) !== ($latJ > $lat) && $lon < ($lonJ - $lonI) * ($lat - $latI) / ($latJ - $latI) + $lonI) {
            $inside = !$inside;
        }
    }
    return $inside;
}

function warnings(?float $lat = null, ?float $lon = null): array
{
    if (!class_exists('ZipArchive') || !function_exists('simplexml_load_string')) {
        throw new RuntimeException('ZIP and SimpleXML extensions are required');
    }
    $response = request('https://opendata.dwd.de/weather/alerts/cap/DISTRICT_DWD_STAT/Z_CAP_C_EDZW_LATEST_PVW_STATUS_PREMIUMDWD_DISTRICT_DE.zip', 5000000);
    if ($response['modified'] <= 0 || time() - $response['modified'] > 3600) {
        throw new RuntimeException('Warning data is outdated');
    }
    $path = tempnam(sys_get_temp_dir(), 'veedels-dwd-');
    if ($path === false || file_put_contents($path, $response['body']) === false) {
        throw new RuntimeException('Cannot open warning archive');
    }
    try {
        $zip = new ZipArchive();
        if ($zip->open($path) !== true) {
            throw new RuntimeException('Invalid warning archive');
        }
        try {
            $items = [];
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $xml = $zip->getFromIndex($i, 2000000);
                if ($xml === false) {
                    throw new RuntimeException('Cannot read warning archive entry');
                }
                if (!str_contains($xml, '105315000')) {
                    continue;
                }
                $alert = simplexml_load_string($xml, SimpleXMLElement::class, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
                if ($alert === false) {
                    throw new RuntimeException('Invalid warning XML');
                }
                if ((string) $alert->status !== 'Actual' || !in_array((string) $alert->msgType, ['Alert', 'Update'], true)) {
                    continue;
                }
                foreach ($alert->info as $info) {
                    $applies = false;
                    foreach ($info->area as $area) {
                        $hasPolygon = false;
                        if ($lat !== null && $lon !== null) {
                            foreach ($area->polygon as $polygon) {
                                $hasPolygon = true;
                                if (pointInPolygon($lat, $lon, (string) $polygon)) {
                                    $applies = true;
                                    break;
                                }
                            }
                        }
                        if ($applies) {
                            break;
                        }
                        if ($hasPolygon) {
                            continue;
                        }
                        foreach ($area->geocode as $geocode) {
                            if ((string) $geocode->valueName === 'WARNCELLID' && (string) $geocode->value === '105315000') {
                                $applies = true;
                            }
                        }
                    }
                    if ($applies && (!isset($info->expires) || strtotime((string) $info->expires) > time())) {
                        $items[] = [
                            'headline' => (string) $info->headline,
                            'severity' => (string) $info->severity,
                            'onset' => (string) $info->onset,
                            'expires' => (string) $info->expires,
                        ];
                    }
                }
            }
            return ['warnings' => $items, 'updated' => gmdate(DATE_ATOM, $response['modified'])];
        } finally {
            $zip->close();
        }
    } finally {
        unlink($path);
    }
}

function poolHours(string $slug): array
{
    $allowed = ['agrippabad', 'chorweilerbad', 'genovevabad', 'hoehenbergbad', 'lentpark', 'naturfreibad-vingst', 'ossendorfbad', 'rodenkirchenbad', 'stadionbad', 'wahnbad', 'zollstockbad', 'zuendorfbad'];
    if (!in_array($slug, $allowed, true)) {
        throw new InvalidArgumentException('Invalid pool');
    }
    $page = request('https://koelnbaeder.de/baeder/' . $slug . '/')['body'];
    preg_match_all('~//app\.eaero\.de/api/tableOfHours/(\d+)/([0-9,]+)/([a-f0-9]{32})~', $page, $matches, PREG_SET_ORDER);
    if (!$matches) {
        throw new RuntimeException('Opening hours widget not found');
    }
    $hours = [];
    foreach ($matches as $match) {
        $script = request('https://app.eaero.de/api/tableOfHours/' . $match[1] . '/' . $match[2] . '/' . $match[3])['body'];
        if (!preg_match('/<tr class="toh_today_indicator".*?<\/tr>/s', $script, $row)) {
            throw new RuntimeException('Current opening hours not found');
        }
        if (!preg_match('/<div class="toh_title">([^<]+)<\/div>/', $script, $title)) {
            throw new RuntimeException('Opening hours title not found');
        }
        $document = new DOMDocument();
        if (!$document->loadHTML('<?xml encoding="UTF-8"><table>' . $row[0] . '</table>', LIBXML_NOERROR | LIBXML_NOWARNING | LIBXML_NONET)) {
            throw new RuntimeException('Invalid opening hours');
        }
        $xpath = new DOMXPath($document);
        $date = $xpath->query('//*[contains(concat(" ", normalize-space(@class), " "), " toh_real_date ")]')->item(0);
        if (!$date || preg_replace('/\s+/', '', $date->textContent) !== date('d.m.Y')) {
            throw new RuntimeException('Opening hours date does not match today');
        }
        $actual = $xpath->query('//div[contains(concat(" ", normalize-space(@class), " "), " real ")]')->item(0);
        if (!$actual) {
            throw new RuntimeException('Actual opening hours not found');
        }
        $periods = [];
        foreach ($xpath->query('.//div[contains(concat(" ", normalize-space(@class), " "), " toh_from_to ")]', $actual) as $period) {
            $from = $xpath->query('.//span[contains(concat(" ", normalize-space(@class), " "), " toh_from ")]', $period)->item(0);
            $to = $xpath->query('.//span[contains(concat(" ", normalize-space(@class), " "), " toh_to ")]', $period)->item(0);
            if ($from && $to && preg_match('/^\d{1,2}:\d{2}$/', trim($from->textContent)) && preg_match('/^\d{1,2}:\d{2}$/', trim($to->textContent))) {
                $periods[] = trim($from->textContent) . '–' . trim($to->textContent);
            }
        }
        $closed = $xpath->query('.//*[contains(concat(" ", normalize-space(@class), " "), " toh_closed ")]', $actual)->length > 0;
        if (!$periods && !$closed) {
            throw new RuntimeException('Opening hours could not be interpreted');
        }
        $hours[] = ['name' => html_entity_decode($title[1], ENT_QUOTES | ENT_HTML5, 'UTF-8'), 'periods' => $periods, 'closed' => $closed];
    }
    return ['date' => date('Y-m-d'), 'hours' => $hours];
}

function discoveryFeed(array $discovery, string $name, string $expectedHost): string
{
    $data = $discovery['data'] ?? null;
    if (!is_array($data)) {
        throw new RuntimeException('Invalid GBFS discovery feed');
    }
    $feeds = $data['feeds'] ?? $data['de']['feeds'] ?? $data['en']['feeds'] ?? null;
    if (!is_array($feeds)) {
        throw new RuntimeException('GBFS feed list missing');
    }
    foreach ($feeds as $feed) {
        if (($feed['name'] ?? null) !== $name || !is_string($feed['url'] ?? null)) {
            continue;
        }
        $parts = parse_url($feed['url']);
        if ($parts === false || ($parts['scheme'] ?? '') !== 'https' || ($parts['host'] ?? '') !== $expectedHost ||
            isset($parts['user']) || isset($parts['pass']) || isset($parts['port'])) {
            throw new RuntimeException('Unexpected GBFS feed host');
        }
        return $feed['url'];
    }
    throw new RuntimeException('Required GBFS feed not found');
}

function configuredFeeds(): array
{
    $unavailable = [
        ['name' => 'Voi', 'unavailable' => true],
        ['name' => 'Bolt', 'unavailable' => true],
        ['name' => 'cambio', 'unavailable' => true],
    ];
    $secret = getenv('MOBIDROM_GBFS_CLIENT_SECRET');
    if (!is_string($secret) || $secret === '') {
        return $unavailable;
    }
    try {
        $clientId = getenv('MOBIDROM_GBFS_CLIENT_ID') ?: 'gbfs-api';
        $token = jsonRequest(
            'https://www.mobilitaetsdaten.nrw/keycloak/realms/mobidrom/protocol/openid-connect/token',
            ['Content-Type: application/x-www-form-urlencoded'],
            http_build_query(['grant_type' => 'client_credentials', 'client_id' => $clientId, 'client_secret' => $secret])
        );
        $accessToken = $token['access_token'] ?? null;
        if (!is_string($accessToken) || $accessToken === '' || preg_match('/[\r\n]/', $accessToken)) {
            throw new RuntimeException('Invalid access token');
        }
    } catch (Throwable $error) {
        error_log('GBFS MOBIDROM: ' . $error->getMessage());
        return $unavailable;
    }
    $headers = ['Authorization: Bearer ' . $accessToken];
    $feeds = [];
    foreach ([
        ['name' => 'Voi', 'type' => 'scooter', 'system' => 'voi-koeln'],
        ['name' => 'Bolt', 'type' => 'scooter', 'system' => 'bolt-koeln-bonn'],
        ['name' => 'cambio', 'type' => 'car', 'system' => 'cambio-rheinland'],
    ] as $provider) {
        try {
            $system = $provider['system'];
            $discovery = jsonRequest("https://www.mobilitaetsdaten.nrw/api/systemadapter-gbfs-provider/feed/v3.0/$system/source-$system/gbfs.json", $headers);
            $feed = ['name' => $provider['name'], 'type' => $provider['type'], 'headers' => $headers];
            if ($provider['type'] === 'car') {
                $feed['informationUrl'] = discoveryFeed($discovery, 'station_information', 'www.mobilitaetsdaten.nrw');
                try {
                    $feed['statusUrl'] = discoveryFeed($discovery, 'station_status', 'www.mobilitaetsdaten.nrw');
                } catch (RuntimeException $error) {
                    error_log('GBFS cambio: ' . $error->getMessage());
                    $feed['statusUrl'] = null;
                }
            } else {
                $feed['url'] = discoveryFeed($discovery, 'vehicle_status', 'www.mobilitaetsdaten.nrw');
                $feed['key'] = 'vehicles';
            }
            $feeds[] = $feed;
        } catch (Throwable $error) {
            error_log('GBFS ' . $provider['name'] . ': ' . $error->getMessage());
            $feeds[] = ['name' => $provider['name'], 'unavailable' => true];
        }
    }
    return $feeds;
}

function vehicles(float $lat, float $lon, float $radius): array
{
    $feeds = [
        ['name' => 'KVB-Rad', 'type' => 'bike', 'url' => 'https://gbfs.nextbike.net/maps/gbfs/v2/nextbike_kg/de/free_bike_status.json', 'key' => 'bikes'],
        ['name' => 'Call a Bike', 'type' => 'bike', 'url' => 'https://api.mobidata-bw.de/sharing/gbfs/v3/callabike/vehicle_status', 'key' => 'vehicles'],
        ['name' => 'Dott', 'type' => 'scooter', 'url' => 'https://gbfs.api.ridedott.com/public/v2/cologne/free_bike_status.json', 'key' => 'bikes'],
        ['name' => 'Flinkster', 'type' => 'car', 'informationUrl' => 'https://api.mobidata-bw.de/sharing/gbfs/v3/flinkster_carsharing/station_information', 'statusUrl' => null],
    ];
    $feeds = array_merge($feeds, configuredFeeds());
    $result = [];
    $stations = [];
    $providers = [];
    foreach ($feeds as $feed) {
        if (!empty($feed['unavailable'])) {
            $providers[] = ['name' => $feed['name'], 'available' => false, 'updated' => null];
            continue;
        }
        try {
            if ($feed['type'] === 'car') {
                $information = jsonRequest($feed['informationUrl'], $feed['headers'] ?? []);
                $status = null;
                if ($feed['statusUrl'] !== null) {
                    try {
                        $status = jsonRequest($feed['statusUrl'], $feed['headers']);
                    } catch (RuntimeException $error) {
                        error_log('GBFS cambio: Station status request failed: ' . $error->getMessage());
                    }
                }
                $carsharing = sharingStations(
                    $feed['name'], $information, $status, $lat, $lon, $radius, time()
                );
                $stations = array_merge($stations, $carsharing['stations']);
                $providers[] = [
                    'name' => $feed['name'], 'available' => true, 'updated' => $carsharing['updated'],
                    'statusAvailable' => $carsharing['statusAvailable'], 'statusUpdated' => $carsharing['statusUpdated'],
                ];
                continue;
            }
            $data = jsonRequest($feed['url'], $feed['headers'] ?? []);
            if (!isset($data['data'][$feed['key']]) || !is_array($data['data'][$feed['key']]) || !isset($data['last_updated'])) {
                throw new RuntimeException('Invalid GBFS feed');
            }
            $updated = is_numeric($data['last_updated']) ? (int) $data['last_updated'] : strtotime((string) $data['last_updated']);
            if (!$updated || time() - $updated > 3600 || $updated > time() + 300) {
                throw new RuntimeException('Stale GBFS feed');
            }
            foreach ($data['data'][$feed['key']] as $item) {
                if (!isset($item['lat'], $item['lon']) || !is_numeric($item['lat']) || !is_numeric($item['lon']) ||
                    !isset($item['is_reserved'], $item['is_disabled']) || $item['is_reserved'] || $item['is_disabled']) {
                    continue;
                }
                $meters = distance($lat, $lon, (float) $item['lat'], (float) $item['lon']);
                if ($meters <= $radius) {
                    $result[] = ['provider' => $feed['name'], 'type' => $feed['type'], 'lat' => (float) $item['lat'], 'lon' => (float) $item['lon'], 'distance' => (int) round($meters)];
                }
            }
            $providers[] = ['name' => $feed['name'], 'available' => true, 'updated' => gmdate(DATE_ATOM, $updated)];
        } catch (Throwable $error) {
            error_log('GBFS ' . $feed['name'] . ': ' . $error->getMessage());
            $providers[] = ['name' => $feed['name'], 'available' => false, 'updated' => null];
        }
    }
    usort($result, static fn(array $a, array $b): int => $a['distance'] <=> $b['distance']);
    return ['vehicles' => $result, 'stations' => $stations, 'providers' => $providers];
}

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        respond(['error' => 'Method not allowed'], 405);
    }
    $input = json_decode(file_get_contents('php://input'), true, 512, JSON_THROW_ON_ERROR);
    if (!is_array($input)) {
        throw new InvalidArgumentException('Invalid request');
    }
    $service = $_GET['service'] ?? '';
    switch ($service) {
        case 'geocode':
            $query = requiredString($input, 'query');
            respond(jsonRequest(queryUrl('https://photon.komoot.io/api/', ['q' => $query . ', Köln', 'lat' => 50.938, 'lon' => 6.96, 'limit' => 8, 'lang' => 'de'])));
        case 'reverse':
            $lat = coordinate($input, 'lat', 50.83, 51.09);
            $lon = coordinate($input, 'lon', 6.77, 7.17);
            respond(jsonRequest(queryUrl('https://photon.komoot.io/reverse', ['lat' => $lat, 'lon' => $lon, 'limit' => 10, 'lang' => 'de'])));
        case 'weather':
            $lat = coordinate($input, 'lat', 50.83, 51.09);
            $lon = coordinate($input, 'lon', 6.77, 7.17);
            respond(jsonRequest(queryUrl('https://api.open-meteo.com/v1/forecast', [
                'latitude' => $lat, 'longitude' => $lon, 'current' => 'temperature_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation',
                'daily' => 'temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset', 'forecast_days' => 2,
                'models' => 'dwd_icon_seamless', 'timezone' => 'Europe/Berlin',
            ])));
        case 'water':
            $water = jsonRequest('https://www.pegelonline.wsv.de/webservices/rest-api/v2/stations/K%C3%96LN/W/currentmeasurement.json');
            try {
                $water['history'] = jsonRequest('https://www.pegelonline.wsv.de/webservices/rest-api/v2/stations/K%C3%96LN/W/measurements.json?start=P1D');
            } catch (RuntimeException $error) {
                error_log('PEGELONLINE history: ' . $error->getMessage());
                $water['history'] = null;
            }
            respond($water);
        case 'warnings':
            if (isset($input['lat']) !== isset($input['lon'])) {
                throw new InvalidArgumentException('Both lat and lon are required');
            }
            $lat = isset($input['lat']) ? coordinate($input, 'lat', 50.83, 51.09) : null;
            $lon = isset($input['lon']) ? coordinate($input, 'lon', 6.77, 7.17) : null;
            respond(warnings($lat, $lon));
        case 'streets':
            $street = requiredString($input, 'street', 120);
            $number = requiredString($input, 'number', 12);
            $addition = $input['addition'] ?? '';
            if (!is_string($addition) || mb_strlen($addition) > 12) {
                throw new InvalidArgumentException('Invalid addition');
            }
            respond(jsonRequest(queryUrl('https://www.awbkoeln.de/api/streets', [
                'street_name' => $street, 'building_number' => $number, 'building_number_addition' => trim($addition), 'form' => 'json',
            ])));
        case 'waste':
            $code = requiredString($input, 'streetCode', 20);
            $number = requiredString($input, 'buildingNumber', 20);
            if (!ctype_digit($code)) {
                throw new InvalidArgumentException('Invalid street code');
            }
            $year = (int) date('Y');
            $entries = [];
            $unavailableYears = [];
            foreach ([$year, $year + 1] as $requestedYear) {
                try {
                    $data = jsonRequest(queryUrl('https://www.awbkoeln.de/api/calendar', [
                        'building_number' => $number, 'street_code' => $code, 'start_year' => $requestedYear, 'end_year' => $requestedYear,
                        'start_month' => 1, 'end_month' => 12, 'form' => 'json',
                    ]));
                    if (!isset($data['data']) || !is_array($data['data'])) {
                        throw new RuntimeException('Invalid AWB response');
                    }
                    $entries = array_merge($entries, $data['data']);
                } catch (Throwable $error) {
                    error_log("AWB calendar $requestedYear: " . $error->getMessage());
                    $unavailableYears[] = $requestedYear;
                }
            }
            if (count($unavailableYears) === 2) {
                throw new RuntimeException('Both AWB calendar years are unavailable');
            }
            respond(['data' => $entries, 'unavailableYears' => $unavailableYears]);
        case 'pool':
            respond(poolHours(requiredString($input, 'slug', 50)));
        case 'mobility':
            $lat = coordinate($input, 'lat', 50.83, 51.09);
            $lon = coordinate($input, 'lon', 6.77, 7.17);
            respond(vehicles($lat, $lon, 1000));
        default:
            respond(['error' => 'Unknown service'], 404);
    }
} catch (InvalidArgumentException | JsonException $error) {
    respond(['error' => 'Ungültige Anfrage.'], 400);
} catch (Throwable $error) {
    error_log('Veedels Wächter ' . ($_GET['service'] ?? 'unknown') . ': ' . $error->getMessage());
    respond(['error' => 'Die Datenquelle ist zurzeit nicht erreichbar.'], 502);
}
