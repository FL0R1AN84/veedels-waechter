<?php
declare(strict_types=1);

final class DataSourceException extends RuntimeException
{
    public function __construct(
        public readonly string $reason,
        string $message,
        public readonly ?int $httpStatus = null,
        ?Throwable $previous = null
    ) {
        parent::__construct($message, 0, $previous);
    }
}

function dataSourceFailureReason(Throwable $error): string
{
    return $error instanceof DataSourceException ? $error->reason : 'service_error';
}

function vehicleFeedData(array $data, string $key, int $now): array
{
    $items = $data['data'][$key] ?? null;
    if (!is_array($items) || !array_key_exists('last_updated', $data)) {
        throw new DataSourceException('invalid_response', 'GBFS vehicle feed is missing data or last_updated');
    }

    $lastUpdated = $data['last_updated'];
    $updated = is_numeric($lastUpdated)
        ? (int) $lastUpdated
        : (is_string($lastUpdated) ? strtotime($lastUpdated) : false);
    if (!$updated) {
        throw new DataSourceException('invalid_timestamp', 'GBFS vehicle feed has a missing or invalid last_updated value');
    }
    if ($updated > $now + 300) {
        throw new DataSourceException('future_timestamp', 'GBFS vehicle feed timestamp is more than five minutes in the future');
    }

    return [
        'items' => $items,
        'updated' => $updated,
        'ageSeconds' => max(0, $now - $updated),
        'stale' => $now - $updated > 3600,
    ];
}
