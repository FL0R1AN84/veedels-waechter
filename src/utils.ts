import boundary from './data/cologne-boundary.json'
import type { Location, PhotonFeature, WasteEvent } from './types'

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
]

export function distance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const radians = (value: number) => value * Math.PI / 180
  const a = Math.sin(radians(lat2 - lat1) / 2) ** 2 +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(radians(lon2 - lon1) / 2) ** 2
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(a)))
}

function inRing(lon: number, lat: number, ring: number[][]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!
    const [xj, yj] = ring[j]!
    if (xi === undefined || yi === undefined || xj === undefined || yj === undefined) continue
    if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

export function inCologne(lat: number, lon: number): boolean {
  const [outer, ...holes] = boundary.coordinates
  return !!outer && inRing(lon, lat, outer) && !holes.some(ring => inRing(lon, lat, ring))
}

export function locationFromFeature(feature: PhotonFeature): Location | null {
  const [lon, lat] = feature.geometry.coordinates
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !inCologne(lat, lon)) return null
  const { street = '', housenumber = '', district = '', name = '' } = feature.properties
  const match = housenumber.match(/^(\d+)\s*(.*)$/)
  const address = [street, housenumber].filter(Boolean).join(' ')
  return {
    label: address || name || district || 'Standort in Köln',
    lat, lon, street,
    district,
    number: match?.[1] ?? housenumber,
    addition: match?.[2] ?? '',
  }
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
}

export function dwdWarningsUrl(location: Pick<Location, 'district' | 'street'> | null): string {
  const district = location?.district?.trim().toLocaleLowerCase('de-DE')
  const street = location?.street.trim().toLocaleLowerCase('de-DE')
  const region = (district && dwdWarningRegions[district]) ||
    (street === 'raderthalgürtel' ? 'Rodenkirchen' : null)
  const place = region ? `Köln-${region}` : location ? null : 'Köln-Innenstadt'
  const baseUrl = 'https://www.wettergefahren.de/warnungen/warnsituation.html'
  return place ? `${baseUrl}?ort=${encodeURIComponent(place)}` : baseUrl
}

export function closestPool(location: Location) {
  return pools.map(pool => ({ ...pool, distance: distance(location.lat, location.lon, pool.lat, pool.lon) }))
    .sort((a, b) => a.distance - b.distance)[0]!
}

export function formatDistance(meters: number): string {
  return meters < 1000 ? `${Math.round(meters / 10) * 10} m` : `${(meters / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} km`
}

export function usesMarienhofWasteCalendar(location: Location): boolean {
  const street = location.street.trim().toLocaleLowerCase('de-DE')
  const number = `${location.number}${location.addition}`.replace(/\s/g, '').toLocaleLowerCase('de-DE')
  return (street === 'raderthalgürtel' && /^(?:[45][a-z]?|6[a-d]?)$/.test(number)) ||
    (street === 'leichweg' && /^(?:1|3|5)$/.test(number))
}

const wasteTypes: Record<string, { label: string; color: string }> = {
  grey: { label: 'Restmüll', color: 'gray' },
  blue: { label: 'Papier', color: 'blue' },
  wertstoff: { label: 'Wertstoff', color: 'yellow' },
  brown: { label: 'Bioabfall', color: 'brown' },
  red: { label: 'Arzttonne', color: 'red' },
  xmastree: { label: 'Weihnachtsbaum', color: 'green' },
}

export function nextWasteEvents(events: WasteEvent[], now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  const part = (name: string) => parts.find(item => item.type === name)?.value ?? ''
  const today = `${part('year')}-${part('month')}-${part('day')}`
  const result = new Map<string, { label: string; color: string; date: Date }>()
  for (const event of events) {
    const type = wasteTypes[event.type]
    if (!type) continue
    const date = new Date(event.year, event.month - 1, event.day, 12)
    const key = `${event.year}-${String(event.month).padStart(2, '0')}-${String(event.day).padStart(2, '0')}`
    if (date.getFullYear() !== event.year || date.getMonth() !== event.month - 1 || date.getDate() !== event.day || key < today) continue
    const previous = result.get(event.type)
    if (!previous || date < previous.date) result.set(event.type, { ...type, date })
  }
  return [...result.values()].sort((a, b) => a.date.getTime() - b.date.getTime())
}

export function weatherLabel(code: number): string {
  if (code === 0) return 'Klarer Himmel'
  if (code <= 3) return 'Wolkig'
  if (code <= 48) return 'Neblig'
  if (code <= 67) return 'Regen'
  if (code <= 77) return 'Schnee'
  if (code <= 82) return 'Regenschauer'
  if (code <= 86) return 'Schneeschauer'
  return 'Gewitter'
}

export async function api<T>(service: string, data: object = {}): Promise<T> {
  const response = await fetch(`/api/index.php?service=${encodeURIComponent(service)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!response.ok) throw new Error('Die Datenquelle ist zurzeit nicht erreichbar.')
  return response.json() as Promise<T>
}
