const apiFailureCodes = [
  'network_error',
  'upstream_unavailable',
  'upstream_server_error',
  'upstream_rate_limited',
  'authentication_failed',
  'upstream_http_error',
  'invalid_response',
  'invalid_timestamp',
  'future_timestamp',
  'feed_missing',
  'stale_data',
  'not_configured',
  'not_provided',
  'partial_status',
  'server_configuration',
  'server_storage_error',
  'invalid_request',
  'service_error',
  'unknown_error',
] as const;

export type ApiFailureCode = (typeof apiFailureCodes)[number];

function isApiFailureCode(value: string): value is ApiFailureCode {
  const codes: readonly string[] = apiFailureCodes;
  return codes.includes(value);
}

export class ApiError extends Error {
  readonly code: ApiFailureCode;

  constructor(code: ApiFailureCode) {
    super('Die Datenquelle ist zurzeit nicht erreichbar.');
    this.name = 'ApiError';
    this.code = code;
  }
}

const apiFailureDescriptions: Partial<Record<ApiFailureCode, string>> = {
  network_error: 'Verbindung zum Anwendungsserver fehlgeschlagen.',
  upstream_unavailable: 'Datenquelle momentan nicht erreichbar (möglicher Ausfall).',
  upstream_server_error: 'Datenquelle meldet einen Serverfehler (möglicher Ausfall).',
  upstream_rate_limited: 'Datenquelle begrenzt derzeit Anfragen (HTTP 429).',
  authentication_failed: 'Authentifizierung an der Datenquelle fehlgeschlagen.',
  upstream_http_error: 'Datenquelle hat die Anfrage mit einem HTTP-Fehler abgelehnt.',
  invalid_response: 'Datenquelle hat ungültige oder unvollständige Daten geliefert.',
  invalid_timestamp: 'Datenquelle liefert keinen gültigen Zeitstempel.',
  future_timestamp: 'Datenquelle liefert einen Zeitstempel aus der Zukunft.',
  feed_missing: 'Benötigter Datenfeed fehlt bei der Datenquelle.',
  stale_data: 'Datenquelle liefert nur veraltete Daten.',
  not_configured: 'Anbieter ist auf dem Anwendungsserver nicht konfiguriert.',
  not_provided: 'Datenquelle stellt diese Daten nicht bereit.',
  partial_status: 'Datenquelle liefert unvollständige Statusdaten.',
  server_configuration: 'Anwendungsserver ist nicht vollständig konfiguriert.',
  server_storage_error: 'Anwendungsserver kann benötigte temporäre Daten nicht speichern.',
  service_error: 'Anwendungsserver konnte die Antwort nicht verarbeiten.',
};

export function dataSourceFailureDescription(code: ApiFailureCode): string | undefined {
  return apiFailureDescriptions[code];
}

export function apiErrorMessage(error: unknown, source: string, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  const description = apiFailureDescriptions[error.code];
  return description ? `${source}: ${description}` : fallback;
}

export async function api<T>(service: string, data: object = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/index.php?service=${encodeURIComponent(service)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  } catch {
    throw new ApiError('network_error');
  }

  if (!response.ok) {
    let code: ApiFailureCode = 'unknown_error';
    try {
      const payload: unknown = await response.json();
      if (
        payload &&
        typeof payload === 'object' &&
        'error' in payload &&
        payload.error &&
        typeof payload.error === 'object' &&
        'code' in payload.error &&
        typeof payload.error.code === 'string'
      ) {
        if (isApiFailureCode(payload.error.code)) code = payload.error.code;
      }
    } catch {
      code = 'unknown_error';
    }
    throw new ApiError(code);
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError('invalid_response');
  }
}
