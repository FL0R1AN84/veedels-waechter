const dayMilliseconds = 24 * 60 * 60 * 1000;

export type CarnivalInfo =
  | { phase: 'before'; date: Date; daysRemaining: number }
  | { phase: 'during'; date: Date; daysUntilAshWednesday: number }
  | { phase: 'after'; date: Date; daysRemaining: number };

function dateKeyInCologne(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (name: string) => parts.find((item) => item.type === name)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function dateFromKey(key: string): Date {
  return new Date(`${key}T00:00:00Z`);
}

function dateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * dayMilliseconds);
}

function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / dayMilliseconds);
}

function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

function isColognePublicHoliday(date: Date, easter: Date): boolean {
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const fixedHoliday = (month === 1 && day === 1) || (month === 5 && day === 1) ||
    (month === 10 && day === 3) || (month === 11 && day === 1);
  const ascensionDay = addDays(easter, 39);
  return fixedHoliday || dateKey(date) === dateKey(ascensionDay);
}

export function nextCologneTag(now: Date): Date {
  const today = dateKeyInCologne(now);
  const parts = today.split('-').map(Number);
  const year = parts[0] ?? now.getFullYear();
  const month = (parts[1] ?? 1) - 1;

  for (let offset = 0; offset < 24; offset++) {
    const firstOfMonth = new Date(Date.UTC(year, month + offset, 1));
    const firstThursday = 1 + ((4 - firstOfMonth.getUTCDay() + 7) % 7);
    const date = new Date(Date.UTC(firstOfMonth.getUTCFullYear(), firstOfMonth.getUTCMonth(), firstThursday));
    if (
      dateKey(date) >= today &&
      !isColognePublicHoliday(date, easterSunday(date.getUTCFullYear()))
    ) return date;
  }

  throw new Error('Kein kommender KölnTag innerhalb von zwei Jahren gefunden.');
}

export function daysUntilCologneDate(date: Date, now: Date): number {
  return daysBetween(dateFromKey(dateKeyInCologne(now)), date);
}

export function carnivalInfo(now: Date): CarnivalInfo {
  const today = dateKeyInCologne(now);
  const parts = today.split('-').map(Number);
  const year = parts[0] ?? now.getFullYear();
  const easter = easterSunday(year);
  const ashWednesday = addDays(easter, -46);
  const weiberfastnacht = addDays(ashWednesday, -6);
  const novemberEleventh = new Date(Date.UTC(year, 10, 11));

  if (today < dateKey(weiberfastnacht)) {
    return {
      phase: 'before',
      date: weiberfastnacht,
      daysRemaining: daysBetween(dateFromKey(today), weiberfastnacht),
    };
  }

  if (today < dateKey(ashWednesday)) {
    return {
      phase: 'during',
      date: ashWednesday,
      daysUntilAshWednesday: daysBetween(dateFromKey(today), ashWednesday),
    };
  }

  if (today <= dateKey(novemberEleventh)) {
    return {
      phase: 'after',
      date: novemberEleventh,
      daysRemaining: daysBetween(dateFromKey(today), novemberEleventh),
    };
  }

  const nextAshWednesday = addDays(easterSunday(year + 1), -46);
  const nextWeiberfastnacht = addDays(nextAshWednesday, -6);
  return {
    phase: 'before',
    date: nextWeiberfastnacht,
    daysRemaining: daysBetween(dateFromKey(today), nextWeiberfastnacht),
  };
}
