import type { Location } from '../types';
import { neighborhoodsNearLocation } from './location';

const maxUpcomingVeedelEvents = 3;

export interface VeedelEvent {
  id: string;
  title: string;
  type: 'carnival-procession' | 'street-festival' | 'neighborhood-event';
  date: string;
  time?: string;
  neighborhoods: string[];
  routeStreets?: string[];
  routeDescription?: string;
  routeYear?: number;
  sourceName: string;
  sourceUrl: string;
  routeSourceUrl?: string;
  verifiedAt: string;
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
): VeedelEvent[] {
  if (!location) return [];
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const localEventTypes = new Set(['street-festival', 'neighborhood-event']);
  const upcomingEvents = veedelEventsForLocation(events, location)
    .filter((event) => localEventTypes.has(event.type) && event.date >= today)
    .sort((left, right) => left.date.localeCompare(right.date));
  return [...new Map(upcomingEvents.map((event) => [event.id, event])).values()].slice(0, maxUpcomingVeedelEvents);
}

