import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatChipListbox, MatChipsModule } from '@angular/material/chips';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { DashboardApi } from '../../core/api/dashboard.api';
import { DashboardSummary, OccupancyPoint, TopUser } from '../../core/api/dashboard.models';
import { todayInOffice } from '../../shared/office-date';
import { INITIAL_SECTION, SectionState, sectionState } from '../my-reservations/section-state';
import { cancellationRate, dailyOccupancy, todayOccupancy, zoneOccupancy } from './dashboard-calc';
import { PERIODS, PeriodKey, resolvePeriod } from './dashboard-period';
import { OccupancyChartComponent } from './occupancy-chart.component';

@Component({
  selector: 'app-admin-dashboard',
  imports: [MatButtonModule, MatChipsModule, MatProgressBarModule, MatProgressSpinnerModule, OccupancyChartComponent],
  styles: `
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 16px; margin: 16px 0; }
    .kpi { border: 1px solid #e0e0e0; border-radius: 8px; padding: 16px; background: #fff; }
    .kpi-label { font-size: 14px; color: #555; }
    .kpi-value { font-size: 24px; font-weight: 600; }
    .state { padding: 16px 0; }
    .zones { list-style: none; padding: 0; margin: 0; }
    .zone { margin-bottom: 12px; }
    .zone-head { display: flex; align-items: center; gap: 8px; }
    .zone-pct { font-weight: 600; }
    .chip-high { background: #fef3c7; color: #92400e; border-radius: 12px; padding: 2px 8px; font-size: 12px; }
    .zone.high mat-progress-bar { --mdc-linear-progress-active-indicator-color: #f59e0b; --mat-progress-bar-active-indicator-color: #f59e0b; }
    .ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 28ch; display: inline-block; vertical-align: bottom; }
    .top { border-collapse: collapse; width: 100%; }
    .top th, .top td { text-align: left; padding: 6px 8px; border-bottom: 1px solid #e0e0e0; }
  `,
  template: `
    <h1>Дашборд</h1>
    <mat-chip-listbox #periodList aria-label="Период" [value]="range().key" (change)="selectPeriod($event.value)">
      @for (p of periods; track p.key) {
        <mat-chip-option [value]="p.key" color="primary">{{ p.label }}</mat-chip-option>
      }
    </mat-chip-listbox>

    <section aria-label="Показатели">
      @if (summaryState().error) {
        <div class="state">
          <p role="alert">{{ summaryState().error }}</p>
          <button mat-button type="button" (click)="reloadSummary()">Опитай пак</button>
        </div>
      } @else if (summaryState().pending && !summaryState().data) {
        <div class="state"><mat-spinner diameter="28" /></div>
      } @else {
        <div class="kpis">
          <div class="kpi">
            <div class="kpi-label">Заетост днес</div>
            <div class="kpi-value" data-kpi="occupancy">{{ occupancyToday() }}</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Резервации</div>
            <div class="kpi-value" data-kpi="reservations">{{ summaryState().data?.totalReservations }}</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Чакащи сега</div>
            <div class="kpi-value" data-kpi="waiting">{{ summaryState().data?.waitingNow }}</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">Откази</div>
            <div class="kpi-value" data-kpi="cancellations">{{ cancellationText() }}</div>
          </div>
        </div>
      }
    </section>

    <section aria-label="Заетост по дни">
      <h2>Заетост по дни</h2>
      @if (occupancyState().error) {
        <div class="state">
          <p role="alert">{{ occupancyState().error }}</p>
          <button mat-button type="button" (click)="reloadOccupancy()">Опитай пак</button>
        </div>
      } @else if (occupancyState().pending && !occupancyState().data) {
        <div class="state"><mat-spinner diameter="28" /></div>
      } @else if ((occupancyState().data ?? []).length === 0) {
        <p class="state">Няма данни за избрания период.</p>
      } @else {
        <app-occupancy-chart [days]="daily()" />
        <h2>Заетост по зони</h2>
        <ul class="zones">
          @for (z of zones(); track z.zoneId) {
            <li class="zone" [class.high]="z.isHigh">
              <div class="zone-head">
                <span class="ellipsis" [attr.title]="z.zoneName">{{ z.zoneName }}</span>
                <span class="zone-pct">{{ z.percentText }}</span>
                @if (z.isHigh) {
                  <span class="chip-high">Висока заетост</span>
                }
              </div>
              <mat-progress-bar mode="determinate" [value]="z.barWidth" [attr.aria-label]="'Заетост ' + z.zoneName" />
            </li>
          }
        </ul>
      }
    </section>

    <section aria-label="Най-активни потребители">
      <h2>Най-активни потребители</h2>
      @if (topState().error) {
        <div class="state">
          <p role="alert">{{ topState().error }}</p>
          <button mat-button type="button" (click)="reloadTop()">Опитай пак</button>
        </div>
      } @else if (topState().pending && !topState().data) {
        <div class="state"><mat-spinner diameter="28" /></div>
      } @else if ((topState().data ?? []).length === 0) {
        <p class="state">Няма данни за избрания период.</p>
      } @else {
        <table class="top">
          <thead>
            <tr><th scope="col">№</th><th scope="col">Потребител</th><th scope="col">Резервации</th></tr>
          </thead>
          <tbody>
            @for (u of topState().data; track u.userId; let i = $index) {
              <tr>
                <td>{{ i + 1 }}</td>
                <td><span class="ellipsis" [attr.title]="u.fullName">{{ u.fullName }}</span></td>
                <td>{{ u.confirmedCount }}</td>
              </tr>
            }
          </tbody>
        </table>
      }
    </section>
  `,
})
export class AdminDashboardComponent {
  private readonly api = inject(DashboardApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly periods = PERIODS;
  private readonly summaryTick = signal(0);

  private readonly paramPeriod = toSignal(this.route.queryParamMap.pipe(map((p) => p.get('period'))), {
    initialValue: null as string | null,
  });
  protected readonly range = computed(() => resolvePeriod(this.paramPeriod(), todayInOffice()));

  private readonly summaryKey = computed(() => ({ r: this.range(), tick: this.summaryTick() }));
  protected readonly summaryState = toSignal(
    sectionState<DashboardSummary>(toObservable(this.summaryKey), () =>
      this.api.summary(this.summaryKey().r.from, this.summaryKey().r.to),
    ),
    { initialValue: INITIAL_SECTION as SectionState<DashboardSummary> },
  );

  private readonly occupancyTick = signal(0);
  private readonly topTick = signal(0);
  private readonly occupancyKey = computed(() => ({ r: this.range(), tick: this.occupancyTick() }));
  private readonly topKey = computed(() => ({ r: this.range(), tick: this.topTick() }));

  protected readonly occupancyState = toSignal(
    sectionState<OccupancyPoint[]>(toObservable(this.occupancyKey), () =>
      this.api.occupancy(this.occupancyKey().r.from, this.occupancyKey().r.to),
    ),
    { initialValue: INITIAL_SECTION as SectionState<OccupancyPoint[]> },
  );
  protected readonly topState = toSignal(
    sectionState<TopUser[]>(toObservable(this.topKey), () =>
      this.api.topUsers(this.topKey().r.from, this.topKey().r.to),
    ),
    { initialValue: INITIAL_SECTION as SectionState<TopUser[]> },
  );

  protected readonly daily = computed(() => dailyOccupancy(this.occupancyState().data ?? []));
  protected readonly zones = computed(() => zoneOccupancy(this.occupancyState().data ?? []));
  /** Computed like the chart; "-" when today has no data (D-14). */
  protected readonly occupancyToday = computed(() => {
    const v = todayOccupancy(this.occupancyState().data ?? [], this.range().today);
    return v === null ? '-' : `${Math.round(v * 100)}%`;
  });

  protected readonly cancellationText = computed(() => {
    const s = this.summaryState().data;
    const rate = s ? cancellationRate(s.cancellations, s.totalReservations) : null;
    return rate === null ? '-' : `${Math.round(rate * 100)}%`;
  });

  private readonly periodList = viewChild<MatChipListbox>('periodList');

  protected selectPeriod(value: PeriodKey | null): void {
    if (!value) {
      // Clicking the selected chip deselects it; keep the current period selected.
      const list = this.periodList();
      if (list) {
        list.value = this.range().key;
      }
    } else {
      void this.router.navigate([], { relativeTo: this.route, queryParams: { period: value }, queryParamsHandling: 'merge' });
    }
  }

  protected reloadSummary(): void {
    this.summaryTick.update((n) => n + 1);
  }

  protected reloadOccupancy(): void {
    this.occupancyTick.update((n) => n + 1);
  }

  protected reloadTop(): void {
    this.topTick.update((n) => n + 1);
  }
}
