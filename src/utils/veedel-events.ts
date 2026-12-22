import type { Location } from '../types';
import { distance, locationDisplayNeighborhoods, neighborhoodsNearLocation } from './location';

export const veedelEventsPerPage = 3;
export const maxVeedelEventPages = 5;
const maxUpcomingVeedelEvents = veedelEventsPerPage * maxVeedelEventPages;
const maxOtherVeedelEventDistanceMeters = 1500;

export interface VeedelEventCoordinates {
  lat: number;
  lon: number;
}

export interface VeedelEvent {
  id: string;
  title: string;
  type: 'carnival-procession' | 'street-festival' | 'neighborhood-event' | 'christmas-market';
  date: string;
  endDate?: string;
  time?: string;
  neighborhoods: string[];
  routeStreets?: string[];
  routeDescription?: string;
  routeYear?: number;
  venueCoordinates?: VeedelEventCoordinates;
  sourceName: string;
  sourceUrl: string;
  additionalSource?: { name: string; url: string };
  routeSourceUrl?: string;
  verifiedAt: string;
}

export interface UpcomingVeedelEvent extends VeedelEvent {
  distanceMeters?: number;
  isInOwnVeedel: boolean | undefined;
}

const raderthalgurtelNeighborhoods = ['Zollstock', 'Raderthal'];

function normalize(value: string): string {
  return value.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de-DE');
}

function isRaderthalgurtelException(location: Pick<Location, 'street' | 'number' | 'addition'>): boolean {
  if (normalize(location.street) !== 'raderthalgürtel') return false;
  if (!/^\d+$/.test(location.number)) return false;
  const number = Number.parseInt(location.number, 10);
  if (!Number.isInteger(number) || number < 4 || number > 6) return false;
  if (number !== 6) return true;
  const suffix = normalize(location.addition);
  return /^[a-d]?$/.test(suffix);
}

export function neighborhoodsForLocation(
  location: Pick<Location, 'district' | 'street' | 'number' | 'addition' | 'lat' | 'lon'> | null
): string[] {
  if (!location) return [];
  const nearbyNeighborhoods = neighborhoodsNearLocation(location.lat, location.lon);
  const neighborhoods = nearbyNeighborhoods.length ? nearbyNeighborhoods : location.district ? [location.district] : [];
  if (!isRaderthalgurtelException(location)) return neighborhoods;
  return [...new Set([...raderthalgurtelNeighborhoods, ...neighborhoods])];
}

export function veedelEventsForLocation(events: VeedelEvent[], location: Location | null): VeedelEvent[] {
  if (!location) return [];
  const neighborhoods = new Set(neighborhoodsForLocation(location).map(normalize));
  const street = normalize(location.street);
  return events.filter(
    (event) =>
      event.neighborhoods.some((neighborhood) => neighborhoods.has(normalize(neighborhood))) ||
      (!!street && event.routeStreets?.some((routeStreet) => normalize(routeStreet) === street))
  );
}

export function upcomingVeedelEventsForLocation(
  events: VeedelEvent[],
  location: Location | null,
  now: Date
): UpcomingVeedelEvent[] {
  if (!location) return [];
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const localEventTypes = new Set(['street-festival', 'neighborhood-event', 'christmas-market']);
  const displayNeighborhoods = locationDisplayNeighborhoods(location);
  const primaryNeighborhoods = new Set(
    (isRaderthalgurtelException(location)
      ? ['Zollstock']
      : displayNeighborhoods.length ? displayNeighborhoods : location.district ? [location.district] : []
    ).map(normalize)
  );
  const upcomingEvents = [...new Map(veedelEventsForLocation(events, location)
    .filter(
      (event) =>
        localEventTypes.has(event.type) &&
        (event.date >= today || (!!event.endDate && event.endDate >= today))
    )
    .map((event) => [event.id, event])).values()]
    .map((event) => ({
      ...event,
      isInOwnVeedel: primaryNeighborhoods.size && event.neighborhoods.length
        ? event.neighborhoods.some((neighborhood) => primaryNeighborhoods.has(normalize(neighborhood)))
        : undefined,
      ...(event.venueCoordinates
        ? {
            distanceMeters: distance(
              location.lat,
              location.lon,
              event.venueCoordinates.lat,
              event.venueCoordinates.lon
            ),
          }
        : {}),
    }))
    .filter((event) =>
      event.isInOwnVeedel === true ||
      (event.distanceMeters !== undefined && event.distanceMeters <= maxOtherVeedelEventDistanceMeters)
    )
    .sort((left, right) => {
      const priorityDifference = Number(right.isInOwnVeedel === true) - Number(left.isInOwnVeedel === true);
      if (priorityDifference) return priorityDifference;
      const dateDifference = left.date.localeCompare(right.date);
      if (dateDifference) return dateDifference;
      if (left.distanceMeters !== undefined && right.distanceMeters === undefined) return -1;
      if (left.distanceMeters === undefined && right.distanceMeters !== undefined) return 1;
      if (left.distanceMeters !== undefined && right.distanceMeters !== undefined) {
        const distanceDifference = left.distanceMeters - right.distanceMeters;
        if (distanceDifference) return distanceDifference;
      }
      return 0;
    });
  return upcomingEvents.slice(0, maxUpcomingVeedelEvents);
}

