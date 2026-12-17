import { OccupancyPoint } from '../../core/api/dashboard.models';

/** Share of cancelled reservations, or null (rendered "-") when there are none (D-14). */
export function cancellationRate(cancellations: number, total: number): number | null {
  return total > 0 ? cancellations / total : null;
}

export const HIGH_OCCUPANCY = 0.8;

export interface DailyOccupancy {
  date: string;
  /** sum(confirmed)/sum(activeSpots) across zones; null when no active spots (D-15). */
  value: number | null;
  zones: { zoneName: string; occupancy: number }[];
}

function ratio(confirmed: number, spots: number): number | null {
  return spots > 0 ? confirmed / spots : null;
}

/** Per-day load: sum of Confirmed over sum of activeSpots, NOT the mean of percentages. Sorted by date. */
export function dailyOccupancy(rows: readonly OccupancyPoint[]): DailyOccupancy[] {
  const byDate = new Map<string, OccupancyPoint[]>();
  for (const r of rows) {
    const list = byDate.get(r.date);
    if (list) {
      list.push(r);
    } else {
      byDate.set(r.date, [r]);
    }
  }
  return [...byDate.keys()]
    .sort()
    .map((date) => {
      const list = byDate.get(date)!;
      return {
        date,
        value: ratio(
          list.reduce((s, r) => s + r.confirmed, 0),
          list.reduce((s, r) => s + r.activeSpots, 0),
        ),
        zones: list.map((r) => ({ zoneName: r.zoneName, occupancy: r.occupancy })),
      };
    });
}

export interface ZoneOccupancy {
  zoneId: string;
  zoneName: string;
  /** Real value (may exceed 1). */
  value: number | null;
  /** Percent shown as text, real value x100. */
  percentText: string;
  /** Bar width percent, capped at 100 (D-16). */
  barWidth: number;
  isHigh: boolean;
}

export function zoneOccupancy(rows: readonly OccupancyPoint[]): ZoneOccupancy[] {
  const byZone = new Map<string, { name: string; confirmed: number; spots: number }>();
  for (const r of rows) {
    const z = byZone.get(r.zoneId) ?? { name: r.zoneName, confirmed: 0, spots: 0 };
    z.confirmed += r.confirmed;
    z.spots += r.activeSpots;
    byZone.set(r.zoneId, z);
  }
  return [...byZone.entries()].map(([zoneId, z]) => {
    const value = ratio(z.confirmed, z.spots);
    return {
      zoneId,
      zoneName: z.name,
      value,
      percentText: value === null ? '-' : `${Math.round(value * 100)}%`,
      barWidth: value === null ? 0 : Math.min(value, 1) * 100,
      isHigh: value !== null && value > HIGH_OCCUPANCY,
    };
  });
}

/** Occupancy of `today` from rows dated today only; null when none or no active spots (D-14). */
export function todayOccupancy(rows: readonly OccupancyPoint[], today: string): number | null {
  const todays = rows.filter((r) => r.date === today);
  return ratio(
    todays.reduce((s, r) => s + r.confirmed, 0),
    todays.reduce((s, r) => s + r.activeSpots, 0),
  );
}
