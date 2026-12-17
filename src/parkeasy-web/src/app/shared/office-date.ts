const OFFICE_TZ = 'Europe/Sofia';

const partsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: OFFICE_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Europe/Sofia calendar date for the instant `now`, as a local-midnight Date (D-10). */
export function todayInOffice(now: Date = new Date()): Date {
  const parts = partsFormatter.formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return new Date(get('year'), get('month') - 1, get('day'));
}

/** yyyy-MM-dd from local parts; never toISOString (D-10). */
export function formatDate(date: Date): string {
  const y = String(date.getFullYear()).padStart(4, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Parses strict yyyy-MM-dd into a local-midnight Date, or null when malformed/impossible. */
export function parseDate(value: string | null | undefined): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  if (!match) {
    return null;
  }
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
}

export const MAX_DAYS_AHEAD = 14;

export function maxDate(today: Date): Date {
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() + MAX_DAYS_AHEAD);
}
