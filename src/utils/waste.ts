import type { Location, WasteEvent } from '../types';

export function usesMarienhofWasteCalendar(location: Location): boolean {
  const street = location.street.trim().toLocaleLowerCase('de-DE');
  const number = `${location.number}${location.addition}`.replace(/\s/g, '').toLocaleLowerCase('de-DE');
  return (street === 'raderthalgürtel' && /^(?:[45][a-z]?|6[a-d]?)$/.test(number)) ||
    (street === 'leichweg' && /^(?:1|3|5)$/.test(number));
}

const wasteTypes: Record<string, { label: string; color: string }> = {
  grey: { label: 'Restmüll', color: 'gray' },
  blue: { label: 'Papier', color: 'blue' },
  wertstoff: { label: 'Wertstoff', color: 'yellow' },
  brown: { label: 'Bioabfall', color: 'brown' },
  red: { label: 'Arzttonne', color: 'red' },
  xmastree: { label: 'Weihnachtsbaum', color: 'green' },
};

export function nextWasteEvents(events: WasteEvent[], now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const part = (name: string) => parts.find(item => item.type === name)?.value ?? '';
  const today = `${part('year')}-${part('month')}-${part('day')}`;
  const result = new Map<string, { label: string; color: string; date: Date }>();
  for (const event of events) {
    const type = wasteTypes[event.type];
    if (!type) continue;
    const date = new Date(event.year, event.month - 1, event.day, 12);
    const key = `${event.year}-${String(event.month).padStart(2, '0')}-${String(event.day).padStart(2, '0')}`;
    if (date.getFullYear() !== event.year || date.getMonth() !== event.month - 1 || date.getDate() !== event.day || key < today) continue;
    const previous = result.get(event.type);
    if (!previous || date < previous.date) result.set(event.type, { ...type, date });
  }
  return [...result.values()].sort((a, b) => a.date.getTime() - b.date.getTime());
}
