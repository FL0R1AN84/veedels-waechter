export interface Location {
  label: string
  lat: number
  lon: number
  street: string
  district?: string
  number: string
  addition: string
}

export interface PhotonFeature {
  geometry: { coordinates: [number, number] }
  properties: {
    city?: string
    district?: string
    street?: string
    housenumber?: string
    name?: string
    type?: string
    osm_key?: string
    postcode?: string
  }
}

export interface PhotonResponse {
  features: PhotonFeature[]
}

export interface Street {
  street_name: string
  user_street_name: string
  user_building_number: string
  building_number: string
  street_code: string
  zipcode: string
  district: string
}

export interface WasteEvent {
  day: number
  month: number
  year: number
  type: string
}

export interface Weather {
  current: {
    time: string
    temperature_2m: number
    apparent_temperature: number
    weather_code: number
    wind_speed_10m: number
  }
  daily: {
    temperature_2m_max: number[]
    temperature_2m_min: number[]
    precipitation_probability_max: number[]
    sunrise: string[]
    sunset: string[]
  }
}

export interface Water {
  value: number
  timestamp: string
  history: { value: number; timestamp: string }[] | null
  historyError?: DataSourceFailureReason | null
}

export interface WarningResponse {
  warnings: { headline: string; severity?: string; onset: string; expires: string }[]
  updated: string
}

export interface PoolHours {
  date: string
  hours: { name: string; periods: string[]; closed: boolean }[]
}

export interface Vehicle {
  provider: string
  type: 'bike' | 'scooter'
  lat: number
  lon: number
  distance: number
}

export type MobilityRadius = 500 | 750 | 1000
export type MobilityType = 'bike' | 'scooter' | 'car'
export type DataSourceFailureReason =
  | 'not_configured'
  | 'not_provided'
  | 'upstream_unavailable'
  | 'upstream_server_error'
  | 'upstream_rate_limited'
  | 'authentication_failed'
  | 'upstream_http_error'
  | 'invalid_response'
  | 'invalid_timestamp'
  | 'future_timestamp'
  | 'feed_missing'
  | 'partial_status'
  | 'stale_data'
  | 'server_configuration'
  | 'server_storage_error'
  | 'service_error'

export interface Mobility {
  vehicles: Vehicle[]
  stations?: { provider: string; name: string; lat: number; lon: number; distance: number; count: number | null; url?: string }[]
  providers: {
    name: string; available: boolean; updated: string | null; stale?: boolean;
    reason?: DataSourceFailureReason; statusAvailable?: boolean; statusUpdated?: string | null;
    statusReason?: DataSourceFailureReason | null
  }[]
}

export interface TransitDeparture {
  type: 'bus' | 'tram'
  stopName: string
  line: string
  direction: string
  departure: string
  countdown: number
  delay: number
  distanceMeters?: number
}

export interface Transit {
  bus: TransitDeparture[]
  tram: TransitDeparture[]
  updated: string
}
