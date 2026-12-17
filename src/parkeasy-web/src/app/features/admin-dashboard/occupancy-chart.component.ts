import { Component, computed, input } from '@angular/core';
import { DailyOccupancy } from './dashboard-calc';

/** CSS columns chart, no library (D-15). Heights come from numbers only (T-05-22). */
@Component({
  selector: 'app-occupancy-chart',
  styles: `
    .chart { display: flex; align-items: flex-end; gap: 4px; height: 240px; border-bottom: 1px solid #999; border-left: 1px solid #999; padding: 0 4px; position: relative; }
    @media (max-width: 600px) { .chart { height: 160px; } }
    .col { flex: 1; min-width: 4px; height: 100%; display: flex; align-items: flex-end; }
    .bar { width: 100%; background: var(--color-accent, #009688); min-height: 0; }
    .empty { width: 100%; height: 100%; border: 1px dashed #bbb; box-sizing: border-box; }
    .axis { display: flex; justify-content: space-between; font-size: 12px; color: #555; }
    details { margin-top: 8px; }
    table { border-collapse: collapse; width: 100%; }
    th, td { text-align: left; padding: 4px 8px; border-bottom: 1px solid #e0e0e0; }
  `,
  template: `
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
    <div class="axis" aria-hidden="true"><span>0%</span><span>100%</span></div>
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

  protected percent(v: number): string {
    return `${Math.round(v * 100)}%`;
  }

  protected height(v: number): number {
    return Math.min(Math.max(v, 0), 1) * 100;
  }
}
