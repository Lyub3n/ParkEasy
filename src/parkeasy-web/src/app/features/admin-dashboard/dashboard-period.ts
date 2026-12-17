import { formatDate } from '../../shared/office-date';

export type PeriodKey = 'next14' | 'last7' | 'last30';

export const PERIODS: readonly { key: PeriodKey; label: string }[] = [
  { key: 'next14', label: 'Следващите 14 дни' },
  { key: 'last7', label: 'Последните 7' },
  { key: 'last30', label: 'Последните 30' },
];

export const DEFAULT_PERIOD: PeriodKey = 'next14';

/** Whitelist (T-05-20): anything unknown falls back to next14. */
export function normalizePeriod(value: string | null | undefined): PeriodKey {
  return PERIODS.some((p) => p.key === value) ? (value as PeriodKey) : DEFAULT_PERIOD;
}

function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

export interface PeriodRange {
  key: PeriodKey;
  from: string;
  to: string;
  today: string;
}

/** D-13: `today` is the Europe/Sofia date (caller passes todayInOffice()). */
export function resolvePeriod(value: string | null | undefined, today: Date): PeriodRange {
  const key = normalizePeriod(value);
  let from: Date;
  let to: Date;
  switch (key) {
    case 'last7':
      from = addDays(today, -6);
      to = today;
      break;
    case 'last30':
      from = addDays(today, -29);
      to = today;
      break;
    default:
      from = today;
      to = addDays(today, 13);
  }
  return { key, from: formatDate(from), to: formatDate(to), today: formatDate(today) };
}
