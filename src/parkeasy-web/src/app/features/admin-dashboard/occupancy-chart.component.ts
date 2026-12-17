import { Component, computed, input } from '@angular/core';
import { DailyOccupancy } from './dashboard-calc';

/** CSS columns chart, no library (D-15). Heights come from numbers only (T-05-22). */
@Component({
  selector: 'app-occupancy-chart',
  styles: `
    .wrap { display: flex; gap: 4px; }
    .y-axis { display: flex; flex-direction: column; justify-content: space-between; align-items: flex-end; width: 36px; height: 240px; font-size: 12px; line-height: 1; color: #555; flex: none; }
    .plot { flex: 1; min-width: 0; }
    .chart { display: flex; align-items: flex-end; gap: 4px; height: 240px; border-bottom: 1px solid #999; border-left: 1px solid #999; padding: 0 4px; position: relative; }
    .x-axis { display: flex; gap: 4px; padding: 0 4px; font-size: 11px; color: #555; }
    .x-label { flex: 1; min-width: 4px; display: flex; justify-content: center; white-space: nowrap; height: 16px; padding-top: 2px; }
    @media (max-width: 600px) { .chart, .y-axis { height: 160px; } }
    .col { flex: 1; min-width: 4px; height: 100%; display: flex; align-items: flex-end; }
    .bar { width: 100%; background: var(--color-accent, #009688); min-height: 0; }
    .empty { width: 100%; height: 100%; border: 1px dashed #bbb; box-sizing: border-box; }
    details { margin-top: 8px; }
    table { border-collapse: collapse; width: 100%; }
    th, td { text-align: left; padding: 4px 8px; border-bottom: 1px solid #e0e0e0; }
  `,
  template: `
    <div class="wrap">
    <div class="y-axis" aria-hidden="true"><span>100%</span><span>0%</span></div>
    <div class="plot">
    <div class="chart" role="img" [attr.aria-label]="summary()">
      @for (d of days(); track d.date) {
        <div class="col" [attr.title]="d.date + ': ' + (d.value === null ? 'няма данни' : percent(d.value))">
          @if (d.value === null) {
            <div class="empty" aria-hidden="true"></div>
          } @else {
            <div class="bar" [style.height.%]="height(d.value)"></div>
          }
        </div>
      }
    </div>
    <div class="x-axis" aria-hidden="true">
      @for (d of days(); track d.date; let i = $index) {
        <span class="x-label">{{ i % labelStep() === 0 ? shortDate(d.date) : '' }}</span>
      }
    </div>
    </div>
    </div>
    <details>
      <summary>Данни по дни</summary>
      <table>
        <thead>
          <tr><th scope="col">Дата</th><th scope="col">Заетост</th><th scope="col">По зони</th></tr>
        </thead>
        <tbody>
          @for (d of days(); track d.date) {
            <tr>
              <td>{{ d.date }}</td>
              <td>{{ d.value === null ? 'няма данни' : percent(d.value) }}</td>
              <td>
                @for (z of d.zones; track $index) {
                  <span>{{ z.zoneName }}: {{ percent(z.occupancy) }}{{ $last ? '' : '; ' }}</span>
                }
              </td>
            </tr>
          }
        </tbody>
      </table>
    </details>
  `,
})
export class OccupancyChartComponent {
  readonly days = input.required<DailyOccupancy[]>();

  protected readonly summary = computed(() => {
    const values = this.days().flatMap((d) => (d.value === null ? [] : [d.value]));
    if (values.length === 0) {
      return 'Дневна заетост: няма данни';
    }
    return `Дневна заетост: минимум ${this.percent(Math.min(...values))}, максимум ${this.percent(Math.max(...values))}`;
  });

  /** Every column up to 7 days, every 2nd up to 14, otherwise every 5th, so labels fit 360px. */
  protected readonly labelStep = computed(() => {
    const n = this.days().length;
    return n <= 7 ? 1 : n <= 14 ? 2 : 5;
  });

  protected shortDate(iso: string): string {
    return iso.slice(8, 10) + '.' + iso.slice(5, 7);
  }

  protected percent(v: number): string {
    return `${Math.round(v * 100)}%`;
  }

  protected height(v: number): number {
    return Math.min(Math.max(v, 0), 1) * 100;
  }
}
