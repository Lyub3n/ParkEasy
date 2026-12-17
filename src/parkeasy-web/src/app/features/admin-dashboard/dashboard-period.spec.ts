import { todayInOffice } from '../../shared/office-date';
import { cancellationRate } from './dashboard-calc';
import { normalizePeriod, resolvePeriod } from './dashboard-period';

describe('dashboard period', () => {
  const today = new Date(2026, 11, 17);
  const MAX_PERIOD_DAYS = 92;
  const span = (r: { from: string; to: string }) =>
    (Date.parse(r.to) - Date.parse(r.from)) / 86400000 + 1;

  it('next14 is today..today+13', () => {
    expect(resolvePeriod('next14', today)).toEqual({
      key: 'next14', from: '2026-12-17', to: '2026-12-30', today: '2026-12-17',
    });
  });

  it('last7 is today-6..today and last30 is today-29..today', () => {
    const l7 = resolvePeriod('last7', today);
    expect([l7.from, l7.to]).toEqual(['2026-12-11', '2026-12-17']);
    const l30 = resolvePeriod('last30', today);
    expect([l30.from, l30.to]).toEqual(['2026-11-18', '2026-12-17']);
  });

  it('unknown or missing period falls back to next14', () => {
    expect(normalizePeriod('bogus')).toBe('next14');
    expect(normalizePeriod(null)).toBe('next14');
    expect(resolvePeriod('x', today).key).toBe('next14');
  });

  it('every preset is within the backend 92-day limit and from <= to', () => {
    for (const k of ['next14', 'last7', 'last30']) {
      const r = resolvePeriod(k, today);
      expect(span(r)).toBeLessThanOrEqual(MAX_PERIOD_DAYS);
      expect(span(r)).toBeGreaterThanOrEqual(1);
    }
    expect(span(resolvePeriod('next14', today))).toBe(14);
    expect(span(resolvePeriod('last7', today))).toBe(7);
    expect(span(resolvePeriod('last30', today))).toBe(30);
  });

  it('uses the Sofia calendar day near UTC midnight', () => {
    // 22:30 UTC on 16 Dec is 00:30 on 17 Dec in Sofia (UTC+2)
    const r = resolvePeriod('next14', todayInOffice(new Date('2026-12-16T22:30:00Z')));
    expect(r.from).toBe('2026-12-17');
  });

  it('cancellationRate is null at 0 total', () => {
    expect(cancellationRate(0, 0)).toBeNull();
    expect(cancellationRate(1, 4)).toBe(0.25);
  });
});
