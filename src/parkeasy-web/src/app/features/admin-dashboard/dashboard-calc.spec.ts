import { OccupancyPoint } from '../../core/api/dashboard.models';
import { dailyOccupancy, todayOccupancy, zoneOccupancy } from './dashboard-calc';

function row(date: string, zoneId: string, activeSpots: number, confirmed: number): OccupancyPoint {
  return {
    date, zoneId, zoneName: 'Зона ' + zoneId, activeSpots, confirmed,
    occupancy: activeSpots ? confirmed / activeSpots : 0,
  };
}

describe('dashboard calc', () => {
  it('daily value is sum/sum, not the mean of percentages', () => {
    const d = dailyOccupancy([row('2026-12-17', 'a', 2, 1), row('2026-12-17', 'b', 0, 0), row('2026-12-17', 'c', 10, 9)]);
    expect(d.length).toBe(1);
    expect(d[0].value).toBeCloseTo(10 / 12, 10);
  });

  it('a day with zero active spots is null, never NaN', () => {
    expect(dailyOccupancy([row('2026-12-17', 'a', 0, 0)])[0].value).toBeNull();
  });

  it('dates are sorted ascending and unique', () => {
    const d = dailyOccupancy([row('2026-12-19', 'a', 1, 0), row('2026-12-17', 'a', 1, 1), row('2026-12-17', 'b', 1, 1), row('2026-12-18', 'a', 1, 0)]);
    expect(d.map((x) => x.date)).toEqual(['2026-12-17', '2026-12-18', '2026-12-19']);
  });

  it('zone over 100% keeps the real number but caps the bar', () => {
    const z = zoneOccupancy([row('2026-12-17', 'a', 5, 6)])[0];
    expect(z.percentText).toBe('120%');
    expect(z.barWidth).toBe(100);
    expect(z.isHigh).toBeTrue();
  });

  it('isHigh is false at exactly 80% and true above', () => {
    expect(zoneOccupancy([row('d', 'a', 10, 8)])[0].isHigh).toBeFalse();
    expect(zoneOccupancy([row('d', 'a', 100, 81)])[0].isHigh).toBeTrue();
  });

  it('zone aggregates over the period and handles zero spots', () => {
    const z = zoneOccupancy([row('d1', 'a', 2, 1), row('d2', 'a', 2, 2), row('d1', 'b', 0, 0)]);
    expect(z[0].value).toBe(0.75);
    expect(z[1].value).toBeNull();
    expect(z[1].percentText).toBe('-');
    expect(z[1].barWidth).toBe(0);
  });

  it('todayOccupancy uses only today rows and is null without them', () => {
    const rows = [row('2026-12-17', 'a', 4, 1), row('2026-12-18', 'a', 4, 4)];
    expect(todayOccupancy(rows, '2026-12-17')).toBe(0.25);
    expect(todayOccupancy(rows, '2026-12-20')).toBeNull();
    expect(todayOccupancy([row('2026-12-17', 'a', 0, 0)], '2026-12-17')).toBeNull();
  });
});
