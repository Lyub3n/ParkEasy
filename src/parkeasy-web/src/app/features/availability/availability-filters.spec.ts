import { formatDate } from '../../shared/office-date';
import { hasActiveFilters, parseFilters, serializeFilters } from './availability-filters';

describe('availability-filters', () => {
  const today = new Date(2027, 0, 20);
  const todayStr = formatDate(today);
  const zone = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
  const p = (o: Record<string, string>) => new URLSearchParams(o);

  it('uses defaults when empty', () => {
    expect(parseFilters(p({}), today)).toEqual({ date: todayStr, zoneId: null, ev: false, accessible: false });
  });

  it('accepts today and today+14, rejects past and today+15', () => {
    expect(parseFilters(p({ date: '2027-01-20' }), today).date).toBe('2027-01-20');
    expect(parseFilters(p({ date: '2027-02-03' }), today).date).toBe('2027-02-03');
    expect(parseFilters(p({ date: '2027-02-04' }), today).date).toBe(todayStr);
    expect(parseFilters(p({ date: '2027-01-19' }), today).date).toBe(todayStr);
  });

  it('rejects malformed dates, non-GUID zone and non-boolean flags', () => {
    const f = parseFilters(p({ date: '05.01.2027', zoneId: 'abc', ev: '1', accessible: 'yes' }), today);
    expect(f).toEqual({ date: todayStr, zoneId: null, ev: false, accessible: false });
  });

  it('accepts valid zone and flags', () => {
    const f = parseFilters(p({ zoneId: zone, ev: 'true', accessible: 'true' }), today);
    expect(f).toEqual({ date: todayStr, zoneId: zone, ev: true, accessible: true });
  });

  it('serialises omitting defaults', () => {
    expect(serializeFilters({ date: todayStr, zoneId: null, ev: false, accessible: false }, today)).toEqual({});
    expect(serializeFilters({ date: '2027-01-25', zoneId: zone, ev: true, accessible: true }, today)).toEqual({
      date: '2027-01-25',
      zoneId: zone,
      ev: 'true',
      accessible: 'true',
    });
  });

  it('hasActiveFilters ignores date', () => {
    expect(hasActiveFilters({ date: '2027-01-25', zoneId: null, ev: false, accessible: false })).toBeFalse();
    expect(hasActiveFilters({ date: todayStr, zoneId: null, ev: true, accessible: false })).toBeTrue();
  });
});
