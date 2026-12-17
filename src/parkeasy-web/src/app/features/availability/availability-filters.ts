import { formatDate, maxDate, parseDate } from '../../shared/office-date';

export interface AvailabilityFilters {
  /** yyyy-MM-dd */
  date: string;
  zoneId: string | null;
  ev: boolean;
  accessible: boolean;
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ParamBag = Record<string, unknown> | { get(name: string): string | null };

function read(params: ParamBag, name: string): string | null {
  if (typeof (params as { get?: unknown }).get === 'function') {
    return (params as { get(n: string): string | null }).get(name);
  }
  const v = (params as Record<string, unknown>)[name];
  return typeof v === 'string' ? v : null;
}

/** D-09: invalid values fall back to defaults (today, all zones, flags off). Never throws. */
export function parseFilters(params: ParamBag, today: Date): AvailabilityFilters {
  const parsed = parseDate(read(params, 'date'));
  const inRange = parsed !== null && parsed >= today && parsed <= maxDate(today);
  const zone = read(params, 'zoneId');
  return {
    date: inRange ? formatDate(parsed) : formatDate(today),
    zoneId: zone !== null && GUID.test(zone) ? zone : null,
    ev: read(params, 'ev') === 'true',
    accessible: read(params, 'accessible') === 'true',
  };
}

/** Omits defaults so the URL stays clean. */
export function serializeFilters(filters: AvailabilityFilters, today: Date): Record<string, string> {
  const out: Record<string, string> = {};
  if (filters.date !== formatDate(today)) {
    out['date'] = filters.date;
  }
  if (filters.zoneId) {
    out['zoneId'] = filters.zoneId;
  }
  if (filters.ev) {
    out['ev'] = 'true';
  }
  if (filters.accessible) {
    out['accessible'] = 'true';
  }
  return out;
}

export function hasActiveFilters(filters: AvailabilityFilters): boolean {
  return filters.zoneId !== null || filters.ev || filters.accessible;
}
