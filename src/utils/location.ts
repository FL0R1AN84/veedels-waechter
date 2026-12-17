import boundary from '../data/cologne-boundary.json';
import veedelBoundaryData from '../data/veedel-boundaries.json';
import type { Location, PhotonFeature, Street } from '../types';

type Position = number[];
type PolygonCoordinates = Position[][];
interface VeedelBoundary {
  name: string;
  polygons: PolygonCoordinates[];
}

const veedelBoundaries: VeedelBoundary[] = veedelBoundaryData.features.map((feature) => ({
  name: feature.properties.name,
  polygons: [feature.geometry.coordinates],
}));
const veedelNamesByNormalizedName = new Map(
  veedelBoundaries.map(({ name }) => [name.normalize('NFC').trim().toLocaleLowerCase('de-DE'), name])
);

export const pools = [
  { name: 'Agrippabad', slug: 'agrippabad', lat: 50.9327821, lon: 6.9520551 },
  { name: 'Chorweilerbad', slug: 'chorweilerbad', lat: 51.0222291, lon: 6.8999382 },
  { name: 'Genovevabad', slug: 'genovevabad', lat: 50.9629345, lon: 7.0097695 },
  { name: 'Höhenbergbad', slug: 'hoehenbergbad', lat: 50.9421578, lon: 7.0201027 },
  { name: 'Lentpark', slug: 'lentpark', lat: 50.9583817, lon: 6.9644712 },
  { name: 'Naturfreibad Vingst', slug: 'naturfreibad-vingst', lat: 50.9288234, lon: 7.0276741 },
  { name: 'Ossendorfbad', slug: 'ossendorfbad', lat: 50.964355, lon: 6.90925 },
  { name: 'Rodenkirchenbad', slug: 'rodenkirchenbad', lat: 50.8847702, lon: 7.0022458 },
  { name: 'Stadionbad', slug: 'stadionbad', lat: 50.9337291, lon: 6.8789344 },
  { name: 'Wahnbad', slug: 'wahnbad', lat: 50.8645481, lon: 7.0875053 },
  { name: 'Zollstockbad', slug: 'zollstockbad', lat: 50.904596, lon: 6.9491128 },
  { name: 'Zündorfbad', slug: 'zuendorfbad', lat: 50.8661786, lon: 7.037453 },
];

export function distance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const radians = (value: number) => value * Math.PI / 180;
  const a = Math.sin(radians(lat2 - lat1) / 2) ** 2 +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(radians(lon2 - lon1) / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(a)));
}

function inRing(lon: number, lat: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (xi === undefined || yi === undefined || xj === undefined || yj === undefined) continue;
    if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function inCologne(lat: number, lon: number): boolean {
  const [outer, ...holes] = boundary.coordinates;
  return !!outer && inRing(lon, lat, outer) && !holes.some(ring => inRing(lon, lat, ring));
}

function distanceToSegmentMeters(lon: number, lat: number, start: Position, end: Position): number {
  const [startLon, startLat] = start;
  const [endLon, endLat] = end;
  if (startLon === undefined || startLat === undefined || endLon === undefined || endLat === undefined)
    return Number.POSITIVE_INFINITY;
  const metersPerDegree = 111320;
  const longitudeScale = metersPerDegree * Math.cos(lat * Math.PI / 180);
  const startX = (startLon - lon) * longitudeScale;
  const startY = (startLat - lat) * metersPerDegree;
  const endX = (endLon - lon) * longitudeScale;
  const endY = (endLat - lat) * metersPerDegree;
  const segmentX = endX - startX;
  const segmentY = endY - startY;
  const segmentLengthSquared = segmentX ** 2 + segmentY ** 2;
  const projection = segmentLengthSquared
    ? Math.max(0, Math.min(1, -(startX * segmentX + startY * segmentY) / segmentLengthSquared))
    : 0;
  return Math.hypot(startX + projection * segmentX, startY + projection * segmentY);
}

function distanceToRingMeters(lon: number, lat: number, ring: Position[]): number {
  let minimum = Number.POSITIVE_INFINITY;
  for (let index = 0; index < ring.length; index++) {
    const start = ring[index];
    const end = ring[(index + 1) % ring.length];
    if (start && end) minimum = Math.min(minimum, distanceToSegmentMeters(lon, lat, start, end));
  }
  return minimum;
}

function distanceToPolygonMeters(lon: number, lat: number, polygon: PolygonCoordinates): number {
  const [outer, ...holes] = polygon;
  if (!outer) return Number.POSITIVE_INFINITY;
  if (inRing(lon, lat, outer) && !holes.some((hole) => inRing(lon, lat, hole))) return 0;
  return polygon.reduce(
    (minimum, ring) => Math.min(minimum, distanceToRingMeters(lon, lat, ring)),
    Number.POSITIVE_INFINITY
  );
}

export function neighborhoodsNearLocation(lat: number, lon: number, borderDistanceMeters = 250): string[] {
  return veedelBoundaries
    .filter((feature) =>
      feature.polygons.some((polygon) => distanceToPolygonMeters(lon, lat, polygon) <= borderDistanceMeters)
    )
    .map((feature) => feature.name);
}

export function neighborhoodsAtLocation(lat: number, lon: number): string[] {
  return veedelBoundaries
    .filter((feature) =>
      feature.polygons.some((polygon) => distanceToPolygonMeters(lon, lat, polygon) === 0)
    )
    .map((feature) => feature.name);
}

function appendNeighborhood(address: string, neighborhoods: string[]): string {
  const normalizedAddress = address.normalize('NFC').trim().toLocaleLowerCase('de-DE');
  const missingNeighborhoods = neighborhoods.filter((neighborhood) => {
    const normalizedNeighborhood = neighborhood.normalize('NFC').trim().toLocaleLowerCase('de-DE');
    return normalizedAddress !== normalizedNeighborhood && !normalizedAddress.endsWith(`, ${normalizedNeighborhood}`);
  });
  return missingNeighborhoods.length ? `${address}, ${missingNeighborhoods.join(' / ')}` : address;
}

export function locationDisplayNeighborhoods(
  location: Pick<Location, 'district' | 'lat' | 'lon'>
): string[] {
  const neighborhoodsAtPoint = neighborhoodsAtLocation(location.lat, location.lon);
  const nearbyNeighborhoods = neighborhoodsNearLocation(location.lat, location.lon);
  const geocodedNeighborhood = location.district
    ? nearbyNeighborhoods.find(
        (neighborhood) =>
          neighborhood.normalize('NFC').trim().toLocaleLowerCase('de-DE') ===
          location.district?.normalize('NFC').trim().toLocaleLowerCase('de-DE')
      )
    : undefined;
  return geocodedNeighborhood
    ? [geocodedNeighborhood]
    : neighborhoodsAtPoint.length
      ? neighborhoodsAtPoint
      : nearbyNeighborhoods;
}

export function locationDisplayLabel(
  location: Pick<Location, 'label' | 'district' | 'lat' | 'lon'>
): string {
  return appendNeighborhood(location.label, locationDisplayNeighborhoods(location));
}

export function wasteStreetDisplayLabel(
  street: Pick<Street, 'user_street_name' | 'user_building_number' | 'district'>
): string {
  const address = `${street.user_street_name} ${street.user_building_number}`.trim();
  const normalizedDistrict = street.district.normalize('NFC').trim().toLocaleLowerCase('de-DE');
  const neighborhood = veedelNamesByNormalizedName.get(normalizedDistrict);
  return appendNeighborhood(address, neighborhood ? [neighborhood] : []);
}

export function locationFromFeature(feature: PhotonFeature): Location | null {
  const [lon, lat] = feature.geometry.coordinates;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !inCologne(lat, lon)) return null;
  const { street = '', housenumber = '', district = '', name = '' } = feature.properties;
  const match = housenumber.match(/^(\d+)\s*(.*)$/);
  const address = [street, housenumber].filter(Boolean).join(' ');
  return {
    label: address || name || district || 'Standort in Köln',
    lat, lon, street,
    district,
    number: match?.[1] ?? housenumber,
    addition: match?.[2] ?? '',
  };
}

export function locationFromMapFeatures(features: PhotonFeature[], lat: number, lon: number): Location | null {
  const validFeatures = features.filter((feature) => {
    const [featureLon, featureLat] = feature.geometry.coordinates;
    return Number.isFinite(featureLat) && Number.isFinite(featureLon) && inCologne(featureLat, featureLon);
  });
  const nearestByDistance = (items: PhotonFeature[]) =>
    [...items].sort((left, right) => {
      const [leftLon, leftLat] = left.geometry.coordinates;
      const [rightLon, rightLat] = right.geometry.coordinates;
      return distance(lat, lon, leftLat, leftLon) - distance(lat, lon, rightLat, rightLon);
    });
  const road = nearestByDistance(
    validFeatures.filter((feature) => feature.properties.osm_key === 'highway' && feature.properties.name?.trim())
  )[0];
  const address = nearestByDistance(
    validFeatures.filter((feature) => feature.properties.street?.trim())
  )[0];
  const street = road?.properties.name?.trim() || address?.properties.street?.trim();
  if (!street) return null;

  const normalizedStreet = street.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de-DE');
  const nearestHouse = nearestByDistance(
    validFeatures.filter((feature) =>
      feature.properties.housenumber?.trim() &&
      feature.properties.street?.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de-DE') === normalizedStreet
    )
  )[0];
  const houseNumber = nearestHouse?.properties.housenumber?.trim();
  const parsedHouseNumber = houseNumber?.match(/^(\d+)\s*(.*)$/);

  return {
    label: houseNumber ? `${street} ${houseNumber}` : street,
    lat,
    lon,
    street,
    district: road?.properties.district || address?.properties.district,
    number: parsedHouseNumber?.[1] ?? '',
    addition: parsedHouseNumber?.[2] ?? '',
  };
}

const dwdWarningRegions: Record<string, string> = {
  'altstadt-nord': 'Innenstadt',
  'altstadt-süd': 'Innenstadt',
  'neustadt-nord': 'Innenstadt',
  'neustadt-süd': 'Innenstadt',
  deutz: 'Innenstadt',
  bayenthal: 'Rodenkirchen',
  marienburg: 'Rodenkirchen',
  raderberg: 'Rodenkirchen',
  raderthal: 'Rodenkirchen',
  rodenkirchen: 'Rodenkirchen',
  rondorf: 'Rodenkirchen',
  hahnwald: 'Rodenkirchen',
  weiß: 'Rodenkirchen',
  sürth: 'Rodenkirchen',
  godorf: 'Rodenkirchen',
  immendorf: 'Rodenkirchen',
  meschenich: 'Rodenkirchen',
  zollstock: 'Rodenkirchen',
  lindenthal: 'Lindenthal',
  klettenberg: 'Lindenthal',
  sülz: 'Lindenthal',
  braunsfeld: 'Lindenthal',
  müngersdorf: 'Lindenthal',
  junkersdorf: 'Lindenthal',
  weiden: 'Lindenthal',
  lövenich: 'Lindenthal',
  widdersdorf: 'Lindenthal',
  marsdorf: 'Lindenthal',
  ehrenfeld: 'Ehrenfeld',
  neuehrenfeld: 'Ehrenfeld',
  bickendorf: 'Ehrenfeld',
  vogelsang: 'Ehrenfeld',
  'bocklemünd/mengenich': 'Ehrenfeld',
  ossendorf: 'Ehrenfeld',
  nippes: 'Nippes',
  mauenheim: 'Nippes',
  riehl: 'Nippes',
  niehl: 'Nippes',
  weidenpesch: 'Nippes',
  longerich: 'Nippes',
  bilderstöckchen: 'Nippes',
  chorweiler: 'Chorweiler',
  blumenberg: 'Chorweiler',
  merkenich: 'Chorweiler',
  fühlingen: 'Chorweiler',
  seeberg: 'Chorweiler',
  heimersdorf: 'Chorweiler',
  lindweiler: 'Chorweiler',
  pesch: 'Chorweiler',
  esch: 'Chorweiler',
  auweiler: 'Chorweiler',
  'esch/auweiler': 'Chorweiler',
  'volkhoven/weiler': 'Chorweiler',
  porz: 'Porz',
  poll: 'Porz',
  westhoven: 'Porz',
  ensen: 'Porz',
  gremberghoven: 'Porz',
  eil: 'Porz',
  urbach: 'Porz',
  elsdorf: 'Porz',
  wahn: 'Porz',
  wahnheide: 'Porz',
  lind: 'Porz',
  libur: 'Porz',
  zündorf: 'Porz',
  finkenberg: 'Porz',
  kalk: 'Kalk',
  'humboldt/gremberg': 'Kalk',
  vingst: 'Kalk',
  höhenberg: 'Kalk',
  ostheim: 'Kalk',
  merheim: 'Kalk',
  brück: 'Kalk',
  'rath/heumar': 'Kalk',
  neubrück: 'Kalk',
  mülheim: 'Mülheim',
  buchforst: 'Mülheim',
  buchheim: 'Mülheim',
  holweide: 'Mülheim',
  dellbrück: 'Mülheim',
  dünnwald: 'Mülheim',
  stammheim: 'Mülheim',
  flittard: 'Mülheim',
};

export function dwdWarningsUrl(location: Pick<Location, 'district' | 'street'> | null): string {
  const district = location?.district?.trim().toLocaleLowerCase('de-DE');
  const street = location?.street.trim().toLocaleLowerCase('de-DE');
  const region = (district && dwdWarningRegions[district]) ||
    (street === 'raderthalgürtel' ? 'Rodenkirchen' : null);
  const place = region ? `Köln-${region}` : location ? null : 'Köln-Innenstadt';
  const baseUrl = 'https://www.wettergefahren.de/warnungen/warnsituation.html';
  return place ? `${baseUrl}?ort=${encodeURIComponent(place)}` : baseUrl;
}

export function closestPool(location: Location) {
  return pools.map(pool => ({ ...pool, distance: distance(location.lat, location.lon, pool.lat, pool.lon) }))
    .sort((a, b) => a.distance - b.distance)[0]!;
}

export function formatDistance(meters: number): string {
  return meters < 1000 ? `${Math.round(meters / 10) * 10} m` : `${(meters / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} km`;
}
